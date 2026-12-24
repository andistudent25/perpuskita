// ============================================================
// pages/BorrowPage.jsx — daftar pinjam (dari Context API) +
// form peminjaman yang dikirim dengan POST.
// Form terkendali (controlled inputs, M9) dengan validasi
// sederhana dan status kirim: idle -> sending -> success/error.
// ============================================================
import { useState } from 'react';
import { coverUrl, postForm } from '../services/api.js';
import { useBorrow } from '../context/BorrowContext.jsx';
import { EmptyState } from '../components/StatusViews.jsx';
import MemberCard from '../components/MemberCard.jsx';
import { successSound } from '../services/sounds.js';

// Sisa hari menuju tenggat (negatif = terlambat).
function daysLeft(iso) {
  const ms = new Date(iso) - new Date(new Date().toDateString());
  return Math.ceil(ms / 86400000);
}

export default function BorrowPage({ onNavigate, onToast }) {
  const { items, removeBook, clearBooks, loans, addLoan, extendLoan, returnLoan } = useBorrow();
  const [form, setForm] = useState({ nama: '', nim: '', tanggal: '' });
  const [sendStatus, setSendStatus] = useState('idle'); // idle|sending|success|error
  const [sendMsg, setSendMsg] = useState('');
  const [lastLoan, setLastLoan] = useState(null);

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.nama.trim() || !form.nim.trim() || !form.tanggal) {
      setSendStatus('error');
      setSendMsg('Nama, NIM, dan tanggal pinjam wajib diisi.');
      return;
    }
    setSendStatus('sending');
    try {
      const res = await postForm({
        type: 'peminjaman',
        nama: form.nama,
        nim: form.nim,
        tanggalPinjam: form.tanggal,
        buku: items.map((b) => ({ id: b.id, judul: b.title })),
      });
      const loan = addLoan({
        nama: form.nama,
        nim: form.nim,
        tanggal: form.tanggal,
        books: items,
        nomor: res.id,
      });
      setLastLoan(loan);
      setSendStatus('success');
      setSendMsg(
        `Pengajuan peminjaman terkirim. Nomor pengajuan: #${res.id}. ` +
          'Tunjukkan kartu anggota digital ini ke petugas perpustakaan.',
      );
      successSound();
      clearBooks();
      setForm({ nama: '', nim: '', tanggal: '' });
      onToast('Pengajuan peminjaman terkirim');
    } catch (err) {
      setSendStatus('error');
      setSendMsg(err.message);
    }
  }

  const loansSection = loans.length > 0 && (
    <section aria-label="Pinjaman aktif" className="loans">
      <h2>Pinjaman Saya</h2>
      <ul className="borrow-list">
        {loans.map((loan, i) => {
          const left = daysLeft(loan.tanggalKembali);
          const tone = left < 0 ? 'loan-late' : left <= 2 ? 'loan-soon' : 'loan-ok';
          return (
            <li className="borrow-item loan-item" key={loan.id} style={{ '--i': i }}>
              <div className="borrow-info">
                <strong>{loan.books.map((b) => b.title).join(' · ')}</strong>
                <span>
                  {loan.nama} ({loan.nim}) · kembali{' '}
                  {new Date(loan.tanggalKembali).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'long', year: 'numeric',
                  })}
                </span>
                <span className={`loan-badge ${tone}`}>
                  {left < 0
                    ? `Terlambat ${Math.abs(left)} hari`
                    : left === 0
                      ? 'Kembali hari ini'
                      : `${left} hari lagi`}
                  {loan.diperpanjang ? ' · sudah diperpanjang' : ''}
                </span>
              </div>
              <div className="loan-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={loan.diperpanjang}
                  onClick={() => {
                    extendLoan(loan.id);
                    onToast('Pinjaman diperpanjang 7 hari');
                  }}
                >
                  Perpanjang
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    returnLoan(loan.id);
                    onToast('Buku ditandai sudah dikembalikan');
                  }}
                >
                  Sudah Kembali
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );

  if (items.length === 0 && sendStatus !== 'success') {
    return (
      <main className="container page-enter">
        <h1>Daftar Pinjam</h1>
        <EmptyState
          title="Daftar pinjam masih kosong"
          message="Tambahkan buku dari Produk dengan tombol Pinjam."
        />
        <p className="center">
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('cart')}>
            Lihat Produk
          </button>
        </p>
        {loansSection}
      </main>
    );
  }

  return (
    <main className="container page-enter">
      <h1>Daftar Pinjam</h1>

      {sendStatus === 'success' ? (
        <div className="status-box status-success" role="status">
          <p className="status-emoji" aria-hidden="true">✓</p>
          <h2>Berhasil</h2>
          <p>{sendMsg}</p>
          {lastLoan && <MemberCard loan={lastLoan} />}
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('cart')}>
            Kembali ke Produk
          </button>
        </div>
      ) : (
        <div className="borrow-layout">
          <section aria-label="Buku yang akan dipinjam">
            <ul className="borrow-list">
              {items.map((book, i) => (
                <li className="borrow-item" key={book.id} style={{ '--i': i }}>
                  {coverUrl(book.coverId, 'S') ? (
                    <img loading="lazy" src={coverUrl(book.coverId, 'S')} alt="" className="borrow-cover" />
                  ) : (
                    <span className="borrow-cover borrow-cover-empty" aria-hidden="true"></span>
                  )}
                  <div className="borrow-info">
                    <strong>{book.title}</strong>
                    <span>{book.authors.join(', ') || 'Penulis tidak diketahui'}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => removeBook(book.id)}
                    aria-label={`Hapus ${book.title} dari daftar pinjam`}
                  >
                    Hapus
                  </button>
                </li>
              ))}
            </ul>
            <p className="book-meta">Total: {items.length} buku (maks. pinjam 3 buku).</p>
          </section>

          <form className="card-form" onSubmit={handleSubmit}>
            <h2>Form Peminjaman</h2>
            <label>
              Nama lengkap
              <input name="nama" value={form.nama} onChange={handleChange} placeholder="Nama sesuai KTM" />
            </label>
            <label>
              NIM
              <input name="nim" value={form.nim} onChange={handleChange} placeholder="Contoh: 211011400123" inputMode="numeric" />
            </label>
            <label>
              Tanggal pinjam
              <input name="tanggal" type="date" value={form.tanggal} onChange={handleChange} />
            </label>
            {sendStatus === 'error' && (
              <p className="form-error" role="alert">{sendMsg}</p>
            )}
            <button
              type="submit"
              className="btn btn-primary btn-large"
              disabled={sendStatus === 'sending'}
            >
              {sendStatus === 'sending' ? 'Mengirim…' : 'Ajukan Peminjaman'}
            </button>
          </form>
        </div>
      )}
      {loansSection}
    </main>
  );
}
