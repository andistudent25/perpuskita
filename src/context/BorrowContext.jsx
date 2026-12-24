// ============================================================
// context/BorrowContext.jsx — state global PerpusKita:
// 1) Daftar Pinjam (buku yang mau dipinjam), dan
// 2) Pinjaman aktif (setelah form terkirim), tersimpan di
//    localStorage supaya tenggatnya tetap terlihat walau
//    halaman dimuat ulang. (Context API, materi M11)
// ============================================================
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const BorrowContext = createContext(null);
const LOANS_KEY = 'perpuskita-loans';
const CART_KEY = 'perpuskita-cart';

// Harga buku deterministik dari judul (simulasi toko buku).
export function bookPrice(book) {
  // Buku upload berbayar memakai harga yang diisi peng-upload/admin.
  if (Number(book?.price) > 0) return Number(book.price);
  const key = String(book?.id || book?.title || '');
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return 45000 + (hash % 29) * 5000; // Rp45.000 – Rp185.000
}
export function formatRupiah(n) {
  return `Rp${n.toLocaleString('id-ID')}`;
}
// Denda keterlambatan: Rp1.000 per hari.
export function loanFine(loan) {
  if (loan.dendaDibayar) return 0;
  const days = Math.ceil((Date.now() - new Date(loan.tanggalKembali)) / 86400000);
  return days > 0 ? days * 1000 : 0;
}

function loadLoans() {
  try {
    return JSON.parse(localStorage.getItem(LOANS_KEY)) || [];
  } catch {
    return [];
  }
}
function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

export function BorrowProvider({ children }) {
  const [items, setItems] = useState([]);
  const [loans, setLoans] = useState(loadLoans);
  const [cart, setCart] = useState(loadCart);

  useEffect(() => {
    localStorage.setItem(LOANS_KEY, JSON.stringify(loans));
  }, [loans]);
  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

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

  // Catat pinjaman aktif: masa pinjam 7 hari dari tanggal pinjam.
  function addLoan({ nama, nim, tanggal, books, nomor }) {
    const start = new Date(`${tanggal}T00:00:00`);
    const due = new Date(start);
    due.setDate(due.getDate() + 7);
    const loan = {
      id: `loan-${Date.now()}`,
      nama,
      nim,
      nomor,
      tanggalPinjam: start.toISOString(),
      tanggalKembali: due.toISOString(),
      diperpanjang: false,
      books: books.map((b) => ({ id: b.id, title: b.title, authors: b.authors })),
    };
    setLoans((prev) => [loan, ...prev]);
    return loan;
  }

  // Perpanjang sekali, tambah 7 hari.
  function extendLoan(id) {
    setLoans((prev) =>
      prev.map((loan) => {
        if (loan.id !== id || loan.diperpanjang) return loan;
        const due = new Date(loan.tanggalKembali);
        due.setDate(due.getDate() + 7);
        return { ...loan, tanggalKembali: due.toISOString(), diperpanjang: true };
      }),
    );
  }

  function returnLoan(id) {
    setLoans((prev) => prev.filter((loan) => loan.id !== id));
  }

  // Bayar denda keterlambatan: denda dianggap lunas, pinjaman tetap aktif.
  function payFine(id) {
    setLoans((prev) =>
      prev.map((loan) => (loan.id === id ? { ...loan, dendaDibayar: true } : loan)),
    );
  }

  // Keranjang belanja buku
  function addToCart(book) {
    setCart((prev) =>
      prev.some((b) => b.id === book.id)
        ? prev
        : [...prev, { id: book.id, title: book.title, authors: book.authors, coverId: book.coverId, price: bookPrice(book) }],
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
      loans, addLoan, extendLoan, returnLoan, payFine,
      cart, addToCart, removeFromCart, clearCart, inCart,
    }),
    [items, loans, cart],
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
