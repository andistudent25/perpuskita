// ============================================================
// context/BorrowContext.jsx — state global PerpusKita:
// 1) Daftar Pinjam (buku yang mau dipinjam, state lokal),
// 2) Pinjaman Saya (dari database Supabase lewat services/db.js,
//    BUKAN localStorage), dan
// 3) Daftar beli / Pesanan Saya (localStorage per pengguna,
//    harga final disimpan apa adanya dari pemanggil).
// Semua fungsi pinjaman bersifat async dan melempar error
// Bahasa Indonesia dari db.js bila gagal — tidak ada sukses palsu.
// ============================================================
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import {
  cachedSettings,
  createLoan,
  extendLoanDb,
  fetchMyLoans,
  fetchSettings,
  loanFineAmount,
  requestFineVerification as requestFineVerificationDb,
  returnLoanDb,
} from '../services/db.js';
import { effectivePrice } from '../services/pricing.js';

const BorrowContext = createContext(null);
const CART_KEY = 'perpuskita-cart';
const LEGACY_LOANS_KEY = 'perpuskita-loans';
const scopedKey = (key, userId) => `${key}:${userId || 'guest'}`;

// Harga akhir satu sumber: pricing.js. Pemanggil yang sudah punya
// harga final (mis. setelah override admin) meneruskannya lewat
// book.price dan harga itu yang disimpan, tidak dihitung ulang.
export const bookPrice = effectivePrice;
export { formatRupiah } from '../services/pricing.js';

// Denda keterlambatan menurut tarif pengaturan (finePerDay).
export function loanFine(loan) {
  return loanFineAmount(loan, cachedSettings().finePerDay);
}

export function BorrowProvider({ children }) {
  const { user } = useAuth();
  const storageUserId = user?.id || null;
  const skipCartPersist = useRef(false);
  const loansRequestRef = useRef(0);
  const [items, setItems] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loansLoading, setLoansLoading] = useState(false);
  const [loansError, setLoansError] = useState('');
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem(scopedKey(CART_KEY, storageUserId))) || []; } catch { return []; }
  });

  // Muat ulang pinjaman dari database. Tamu: daftar kosong.
  // Melempar error (sudah dicatat ke loansError) supaya pemanggil
  // yang menunggu bisa menampilkan pesan jujur.
  const refreshLoans = useCallback(async () => {
    const requestId = ++loansRequestRef.current;
    if (!storageUserId) {
      setLoans([]);
      setLoansError('');
      setLoansLoading(false);
      return [];
    }
    setLoansLoading(true);
    try {
      const [rows] = await Promise.all([fetchMyLoans(), fetchSettings()]);
      if (loansRequestRef.current !== requestId) return rows;
      setLoans(rows);
      setLoansError('');
      return rows;
    } catch (err) {
      if (loansRequestRef.current === requestId) {
        setLoansError(err?.message || 'Pinjaman gagal dimuat dari database.');
      }
      throw err;
    } finally {
      if (loansRequestRef.current === requestId) setLoansLoading(false);
    }
  }, [storageUserId]);

  // Ganti pengguna: daftar beli mengikuti akun, daftar pinjam
  // dikosongkan, pinjaman dimuat dari database akun tersebut.
  useEffect(() => {
    skipCartPersist.current = true;
    try { setCart(JSON.parse(localStorage.getItem(scopedKey(CART_KEY, storageUserId))) || []); }
    catch { setCart([]); }
    setItems([]);
    // Pinjaman lama di localStorage tidak dipakai lagi.
    try { localStorage.removeItem(scopedKey(LEGACY_LOANS_KEY, storageUserId)); } catch { /* abaikan */ }
    refreshLoans().catch(() => { /* pesan sudah ada di loansError */ });
  }, [storageUserId, refreshLoans]);

  useEffect(() => {
    if (skipCartPersist.current) { skipCartPersist.current = false; return; }
    try { localStorage.setItem(scopedKey(CART_KEY, storageUserId), JSON.stringify(cart)); }
    catch { /* penyimpanan penuh: daftar beli tetap hidup di state */ }
  }, [cart, storageUserId]);

  function addBook(book) {
    setItems((prev) =>
      prev.some((b) => b.id === book.id) ? prev : [...prev, book],
    );
  }
  function removeBook(id) {
    setItems((prev) => prev.filter((b) => b.id !== id));
  }
  function clearBooks() {
    setItems([]);
  }
  function isBorrowed(id) {
    return items.some((b) => b.id === id);
  }

  function resolveLoan(idOrLoan) {
    if (idOrLoan && typeof idOrLoan === 'object') return idOrLoan;
    return loans.find((loan) => String(loan.id) === String(idOrLoan)) || { id: idOrLoan };
  }
  function replaceLoan(updated) {
    setLoans((prev) => prev.map((loan) => (String(loan.id) === String(updated.id) ? updated : loan)));
  }
  function requireUser() {
    if (!storageUserId) throw new Error('Masuk terlebih dahulu untuk melanjutkan.');
  }

  // Buat pinjaman di database. Lama pinjam dari pengaturan
  // (cachedSettings().loanDays) kecuali pemanggil menentukan lain.
  // Parameter lama seperti tanggal/nomor diabaikan: tanggal dan
  // nomor pinjaman ditentukan database.
  async function addLoan({ nama, nim, books, loanDays } = {}) {
    requireUser();
    if (!Array.isArray(books) || books.length === 0) {
      throw new Error('Pilih minimal satu buku untuk dipinjam.');
    }
    const loan = await createLoan({
      nama,
      nim,
      books,
      loanDays: loanDays ?? cachedSettings().loanDays,
    });
    setLoans((prev) => [loan, ...prev.filter((l) => String(l.id) !== String(loan.id))]);
    setLoansError('');
    return loan;
  }

  // Perpanjang sekali, tambah lama pinjam pengaturan (atau days).
  async function extendLoan(idOrLoan, days) {
    requireUser();
    const loan = resolveLoan(idOrLoan);
    if (loan.returned) throw new Error('Pinjaman ini sudah dikembalikan, tidak bisa diperpanjang.');
    if (loan.diperpanjang) throw new Error('Pinjaman ini sudah pernah diperpanjang.');
    const updated = await extendLoanDb(loan, days ?? cachedSettings().loanDays);
    replaceLoan(updated);
    return updated;
  }

  // Tandai kembali di database. Pinjaman TETAP tampil di daftar
  // dengan status returned, tidak dihapus begitu saja.
  async function returnLoan(idOrLoan) {
    requireUser();
    const loan = resolveLoan(idOrLoan);
    if (loan.returned) return loan;
    const updated = await returnLoanDb(loan.id);
    replaceLoan(updated);
    return updated;
  }

  // Sudah Scan QRIS denda: minta verifikasi admin.
  // Status menjadi menunggu_verifikasi, BUKAN lunas — lunas hanya
  // setelah admin memverifikasi di database.
  async function requestFineVerification(idOrLoan, amount) {
    requireUser();
    const loan = resolveLoan(idOrLoan);
    const fine = amount ?? loanFine(loan);
    if (!(fine > 0)) throw new Error('Tidak ada denda yang perlu dibayar untuk pinjaman ini.');
    if (loan.fineStatus === 'menunggu_verifikasi') {
      throw new Error('Pembayaran denda pinjaman ini sudah menunggu verifikasi admin.');
    }
    const result = await requestFineVerificationDb(loan, fine);
    if (!result?.marked && !result?.notified) {
      throw new Error('Pembayaran denda belum tercatat di database. Coba lagi sebentar.');
    }
    const updated = { ...loan, fineStatus: 'menunggu_verifikasi', dendaDibayar: false };
    replaceLoan(updated);
    return { ...updated, marked: Boolean(result.marked), notified: Boolean(result.notified) };
  }

  // Alias lama untuk pemanggil yang belum beralih (mis. Meja Admin
  // 3D). Perilakunya jujur: meminta verifikasi admin, bukan lunas.
  const payFine = (idOrLoan, amount) => requestFineVerification(idOrLoan, amount);

  // Daftar beli (Pesanan Saya). Harga yang disimpan adalah harga
  // final dari pemanggil (book.price bila ada); tanpa harga,
  // dihitung sekali lewat effectivePrice. Tidak dihitung ulang
  // di halaman pesanan supaya total QRIS dan order selalu sama.
  function addToCart(book) {
    setCart((prev) =>
      prev.some((b) => b.id === book.id)
        ? prev
        : [...prev, {
          id: book.id,
          title: book.title,
          authors: book.authors || (book.author ? [book.author] : []),
          coverId: book.coverId || null,
          coverPath: book.coverPath || null,
          pdfPath: book.pdfPath || null,
          price: book.price != null ? Number(book.price) || 0 : effectivePrice(book),
        }],
    );
  }
  function removeFromCart(id) {
    setCart((prev) => prev.filter((b) => b.id !== id));
  }
  function clearCart() {
    setCart([]);
  }
  function inCart(id) {
    return cart.some((b) => b.id === id);
  }

  const value = useMemo(
    () => ({
      items, addBook, removeBook, clearBooks, isBorrowed,
      loans, loansLoading, loansError, refreshLoans,
      addLoan, extendLoan, returnLoan, requestFineVerification, payFine,
      cart, addToCart, removeFromCart, clearCart, inCart,
    }),
    // Fungsi-fungsi di atas membaca loans/cart/user terbaru;
    // memo diperbarui setiap state yang mereka baca berubah.
    [items, loans, loansLoading, loansError, refreshLoans, cart, storageUserId], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <BorrowContext.Provider value={value}>{children}</BorrowContext.Provider>
  );
}

export function useBorrow() {
  const ctx = useContext(BorrowContext);
  if (!ctx) throw new Error('useBorrow harus dipakai di dalam BorrowProvider');
  return ctx;
}
