// ============================================================
// pages/CartPage.jsx — keranjang belanja buku.
// Buku yang dibeli dari meja admin Perpustakaan 3D masuk ke
// sini; checkout disimulasikan (POST) dan keranjang dikosongkan.
// ============================================================
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { coverUrl, postForm } from '../services/api.js';
import { formatRupiah, useBorrow } from '../context/BorrowContext.jsx';
import { EmptyState } from '../components/StatusViews.jsx';
import { successSound } from '../services/sounds.js';
import { useAuth } from '../context/AuthContext.jsx';
import { addOrder, logActivity, getCoupons } from '../services/store.js';

export default function CartPage({ onNavigate, onToast }) {
  const { cart, removeFromCart, clearCart } = useBorrow();
  const { user } = useAuth();
  const [status, setStatus] = useState('idle'); // idle|sending|success|error
  const [msg, setMsg] = useState('');
  const [coupon, setCoupon] = useState('');
  const [showQris, setShowQris] = useState(false);
  const [paying, setPaying] = useState(false);
  const discount = getCoupons().find((c) => c.code === coupon.trim().toUpperCase())?.percent || 0;
  const subtotal = cart.reduce((sum, b) => sum + b.price, 0);
  const total = Math.round(subtotal * (1 - (getCoupons().find((c) => c.code === coupon.trim().toUpperCase())?.percent || 0) / 100));

  async function checkout() {
    // Tidak ada transaksi di halaman publik: wajib masuk dulu.
    if (!user) {
      onToast('Masuk atau daftar dulu untuk checkout ');
      onNavigate?.('login');
      return;
    }
    setStatus('sending');
    try {
      const res = await postForm({
        type: 'pembelian-buku',
        buku: cart.map((b) => ({ id: b.id, judul: b.title, harga: b.price })),
        total,
      });
      addOrder({
        id: res.id,
        buyer: user.name,
        email: user.email,
        books: cart.map((b) => ({ title: b.title, price: b.price })),
        total,
        status: 'menunggu',
        at: new Date().toISOString(),
      });
      logActivity(user.name, `Checkout ${cart.length} buku (${total})`);
      setStatus('success');
      setMsg(`Nomor pesanan: #${res.id}. Pembayaranmu sedang diverifikasi admin.`);
      clearCart();
      successSound();
      onToast('Pembelian buku berhasil');
    } catch (err) {
      setStatus('error');
      setMsg(err.message);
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
            title="Belum ada buku dipilih"
            message="Ambil buku di Perpustakaan 3D, bawa ke meja admin, lalu pilih Beli Buku."
          />
          <p className="center" style={{display:'flex',gap:'.6rem',justifyContent:'center',flexWrap:'wrap'}}>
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
          <ul className="borrow-list">
            {cart.map((book, i) => (
              <li className="borrow-item" key={book.id} style={{ '--i': i }}>
                {coverUrl(book.coverId, 'S') ? (
                  <img loading="lazy" src={coverUrl(book.coverId, 'S')} alt="" className="borrow-cover" />
                ) : (
                  <span className="borrow-cover borrow-cover-empty" aria-hidden="true"></span>
                )}
                <div className="borrow-info">
                  <strong>{book.title}</strong>
                  <span>{book.authors.join(', ') || 'Penulis tidak diketahui'}</span>
                  <span className="cart-price">{formatRupiah(book.price)}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => removeFromCart(book.id)}
                  aria-label={`Hapus ${book.title} dari keranjang`}
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
          <section className="card-form" aria-label="Ringkasan belanja">
            <h2>Ringkasan</h2>
            <label>Kode kupon
              <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Contoh: HEMAT10" />
            </label>
            {discount > 0 ? <p>Diskon kupon {discount}% diterapkan</p> : coupon.trim() ? <p>Kode kupon tidak ditemukan</p> : null}
            <p>Total {cart.length} buku</p>
            <p className="cart-total">{formatRupiah(total)}</p>
            {status === 'error' && <p className="form-error" role="alert">{msg}</p>}
            <button
              type="button"
              className="btn btn-primary btn-large"
              disabled={status === 'sending'}
              onClick={() => { setShowQris(true); setPaying(false); }}
            >
              Bayar Sekarang
            </button>
            {showQris && createPortal(
              <div className="qris-modal" role="dialog" aria-label="Pembayaran QRIS">
                <div className="qris-modal-card">
                  
                  <p className="cart-total">{formatRupiah(total)}</p>
                  <img src="/qris-perpuskita.png" alt="QRIS PerpusKita" style={{ width: 240, maxWidth: '100%' }} />
                  
                  <div className="pay-loading" aria-label="Menunggu pembayaran" />
                  <p className="book-meta">'Menunggu pembayaran…'</p>
                  {paying && <div className="pay-loading" aria-label="Memproses pembayaran" />}
                  <button type="button" className="btn btn-primary" onClick={() => { setShowQris(false); checkout(); }}>
                    Sudah Scan — Tunggu Persetujuan Admin
                  </button>
                  <button type="button" className="btn btn-ghost" disabled={paying} onClick={() => setShowQris(false)}>Batal</button>
                </div>
              </div>, document.body)}
          </section>
        </div>
      )}
    </main>
  );
}
