// ============================================================
// pages/CartPage.jsx — isi Pesanan Saya: daftar beli yang belum
// dibayar. Harga tiap buku adalah harga tersimpan saat dipilih,
// totalnya jumlah harga itu — sama persis dengan total order.
// Sudah Scan QRIS membuat order di database (createOrder) yang
// berstatus menunggu verifikasi admin; daftar beli hanya
// dikosongkan setelah order benar-benar tersimpan.
// Kupon lokal dihapus: diskonnya tidak bisa masuk total order
// database secara jujur, jadi tidak ditampilkan sama sekali.
// ============================================================
import { useState } from 'react';
import AppDialog from '../components/AppDialog.jsx';
import { coverUrl } from '../services/api.js';
import { createOrder } from '../services/db.js';
import { formatRupiah, useBorrow } from '../context/BorrowContext.jsx';
import { EmptyState } from '../components/StatusViews.jsx';
import { successSound } from '../services/sounds.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function CartPage({ onNavigate, onToast, onOrderCreated }) {
  const { cart, removeFromCart, clearCart } = useBorrow();
  const { user } = useAuth();
  const [status, setStatus] = useState('idle'); // idle|sending|success|error
  const [msg, setMsg] = useState('');
  const [showQris, setShowQris] = useState(false);
  const total = cart.reduce((sum, b) => sum + (Number(b.price) || 0), 0);

  // Sudah Scan QRIS -> buat order di database. Sukses: daftar
  // beli dikosongkan. Gagal: error jujur, daftar beli utuh.
  async function handleScanned() {
    if (status === 'sending') return;
    if (!user) {
      setShowQris(false);
      onToast('Masuk atau daftar dulu untuk menyelesaikan pesanan');
      onNavigate?.('login');
      return;
    }
    if (cart.length === 0) {
      setShowQris(false);
      return;
    }
    setStatus('sending');
    setMsg('');
    try {
      const order = await createOrder({
        buyerName: user.name,
        email: user.email,
        items: cart,
      });
      setShowQris(false);
      setStatus('success');
      setMsg(
        `Pesanan #${order.id} menunggu verifikasi admin. ` +
          `Total ${formatRupiah(order.total)}. ` +
          'E-book tersedia di Buku Saya setelah pembayaran diverifikasi.',
      );
      clearCart();
      onOrderCreated?.(order);
      successSound();
      onToast(`Pesanan #${order.id} menunggu verifikasi admin`);
    } catch (err) {
      // Dialog QRIS tetap terbuka supaya bisa dicoba lagi;
      // daftar beli tidak dikosongkan.
      setStatus('error');
      setMsg(`${err?.message || 'Pesanan gagal dibuat. Coba lagi sebentar.'} Daftar belimu tidak berubah.`);
    }
  }

  if (status === 'success') {
    return (
      <main className="container page-enter">
        <div className="status-box status-success" role="status">
          <div className="pay-loading" aria-label="Menunggu verifikasi admin" />
          <h2>Menunggu Verifikasi Admin</h2>
          <p>{msg}</p>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('cart')}>
            Kembali ke Produk
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="container page-enter">
      {cart.length === 0 ? (
        <>
          <EmptyState
            title="Daftar beli masih kosong"
            message="Pilih Beli pada buku di Produk, atau ambil buku di Perpustakaan 3D dan bawa ke meja admin."
          />
          <p className="center" style={{ display: 'flex', gap: '.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => onNavigate('room3d')}>
              Ke Perpustakaan 3D
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onNavigate('cart')}>
              Ke Produk
            </button>
          </p>
        </>
      ) : (
        <div className="borrow-layout">
          <ul className="borrow-list" aria-label="Daftar beli">
            {cart.map((book, i) => (
              <li className="borrow-item" key={book.id} style={{ '--i': i }}>
                {coverUrl(book.coverId, 'S') ? (
                  <img loading="lazy" src={coverUrl(book.coverId, 'S')} alt="" className="borrow-cover" />
                ) : (
                  <span className="borrow-cover borrow-cover-empty" aria-hidden="true"></span>
                )}
                <div className="borrow-info">
                  <strong>{book.title}</strong>
                  <span>{(book.authors || []).join(', ') || 'Penulis tidak diketahui'}</span>
                  <span className="cart-price">{formatRupiah(Number(book.price) || 0)}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={status === 'sending'}
                  onClick={() => removeFromCart(book.id)}
                  aria-label={`Hapus ${book.title} dari daftar beli`}
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
          <section className="card-form" aria-label="Ringkasan pesanan">
            <h2>Ringkasan</h2>
            <p>Total {cart.length} buku</p>
            <p className="cart-total">{formatRupiah(total)}</p>
            <p className="book-meta">
              Harga sesuai saat buku dipilih. Setelah Sudah Scan,
              pesanan berstatus Menunggu Verifikasi Admin.
            </p>
            {status === 'error' && !showQris && (
              <p className="form-error" role="alert">{msg}</p>
            )}
            <button
              type="button"
              className="btn btn-primary btn-large"
              disabled={status === 'sending'}
              onClick={() => {
                if (!user) {
                  onToast('Masuk atau daftar dulu untuk menyelesaikan pesanan');
                  onNavigate?.('login');
                  return;
                }
                setStatus('idle');
                setMsg('');
                setShowQris(true);
              }}
            >
              Bayar Sekarang
            </button>
            {showQris && (
              <AppDialog label="Pembayaran QRIS" onClose={() => { if (status !== 'sending') setShowQris(false); }}>
                <div className="qris-modal-card">
                  <h2>Pembayaran QRIS</h2>
                  <p className="cart-total">{formatRupiah(total)}</p>
                  <img src="/qris-perpuskita.png" alt="QRIS PerpusKita" style={{ width: 240, maxWidth: '100%' }} />
                  <p className="book-meta">
                    Pindai QRIS di atas sebesar total pesanan, lalu tekan
                    Sudah Scan. Pesanan dibuat dengan status Menunggu
                    Verifikasi Admin.
                  </p>
                  {status === 'sending' && (
                    <div className="pay-loading" aria-label="Membuat pesanan" />
                  )}
                  {status === 'error' && (
                    <p className="form-error" role="alert">{msg}</p>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={status === 'sending'}
                    onClick={handleScanned}
                  >
                    {status === 'sending' ? 'Membuat pesanan…' : 'Sudah Scan — Menunggu Verifikasi Admin'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={status === 'sending'}
                    onClick={() => setShowQris(false)}
                  >
                    Batal
                  </button>
                </div>
              </AppDialog>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
