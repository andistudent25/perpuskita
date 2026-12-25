// ============================================================
// pages/BorrowPage.jsx — daftar pinjam (dari Context API) +
// form peminjaman yang dikirim dengan POST.
// Form terkendali (controlled inputs, M9) dengan validasi
// sederhana dan status kirim: idle -> sending -> success/error.
// ============================================================
import { useState } from 'react';
import { coverUrl, postForm } from '../services/api.js';
import { useBorrow, loanFine, formatRupiah } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState } from '../components/StatusViews.jsx';
import MemberCard from '../components/MemberCard.jsx';
import { successSound } from '../services/sounds.js';

// Sisa hari menuju tenggat (negatif = terlambat).
function daysLeft(iso) {
  const ms = new Date(iso) - new Date(new Date().toDateString());
  return Math.ceil(ms / 86400000);
}

export default function BorrowPage({ onNavigate, onToast }) {
  const { items, removeBook, clearBooks, loans, addLoan, extendLoan, returnLoan, payFine } = useBorrow();
  const { user } = useAuth();
  const memberNo = user ? 'PK-' + Math.abs([...String(user.email||user.id||'')].reduce((a,c)=>((a<<5)-a+c.charCodeAt(0))|0,0)).toString().padStart(8,'0').slice(0,8) : '';
  const [form, setForm] = useState({ nama: '', tanggal: '' });
  const [sendStatus, setSendStatus] = useState('idle'); // idle|sending|success|error
  const [sendMsg, setSendMsg] = useState('');
  const [lastLoan, setLastLoan] = useState(null);

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.nama.trim() || !memberNo || !form.tanggal) {
      setSendStatus('error');
      setSendMsg('Nama, nomor anggota, dan tanggal pinjam wajib diisi.');
      return;
    }
    setSendStatus('sending');
    try {
      const res = await postForm({
        type: 'peminjaman',
        nama: form.nama,
        nim: memberNo,
        tanggalPinjam: form.tanggal,
        buku: items.map((b) => ({ id: b.id, judul: b.title })),
      });
      const loan = addLoan({
        nama: form.nama,
        nim: memberNo,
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
      setForm({ nama: '', tanggal: '' });
      onToast('Pengajuan peminjaman terkirim');
    } catch (err) {
      setSendStatus('error');
      setSendMsg(err.message);
    }
  }

  const loansSection = loans.length > 0 && (
    <section aria-label="Pinjaman aktif" className="loans">
      <h2>Pinjaman Saya</h2>
      <div style={{overflowX:'auto'}}><table className="admin-table loans-table">
        <thead><tr><th>No</th><th>Judul Buku</th><th>Nomor Anggota</th><th>Tanggal Kembali</th><th>Status</th><th>Denda</th><th>Aksi</th></tr></thead>
        <tbody>{loans.map((loan,i) => { const left = daysLeft(loan.tanggalKembali); const fine = loanFine(loan); return (
          <tr key={loan.id}><td style={{textAlign:'center'}}>{i+1}</td><td>{loan.books.map((b) => b.title).join(' · ')}</td><td>{loan.nim}</td><td>{new Date(loan.tanggalKembali).toLocaleDateString('id-ID')}</td><td>{left < 0 ? `Terlambat ${Math.abs(left)} hari` : left === 0 ? 'Kembali hari ini' : `${left} hari lagi`}</td><td>{fine ? formatRupiah(fine) : 'Rp0'}</td>
          <td><span className="admin-user-actions" style={{justifyContent:'center',flexWrap:'wrap'}}>
            {fine > 0 && <button type="button" className="btn btn-primary" onClick={() => { payFine(loan.id); onToast('Denda dibayar'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M13 10h1v4"/></svg> Bayar</button>}
            <button type="button" className="btn btn-ghost" disabled={loan.diperpanjang} onClick={() => { extendLoan(loan.id); onToast('Pinjaman diperpanjang 7 hari'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/></svg></button>
            <button type="button" className="btn btn-ghost" onClick={() => { returnLoan(loan.id); onToast('Buku ditandai sudah dikembalikan'); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5"/></svg></button>
          </span></td></tr>); })}</tbody>
      </table></div>
    </section>
  );

  if (items.length === 0 && sendStatus !== 'success') {
    return (
      <main className="container page-enter">
        <h1>Daftar Pinjam</h1>
        {loans.length === 0 ? (<>
        <EmptyState
          title="Daftar pinjam masih kosong"
          message="Tambahkan buku dari Produk dengan tombol Pinjam."
        />
        <p className="center">
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('cart')}>
            Lihat Produk
          </button>
        </p>
        </>) : loansSection}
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
              Nomor Anggota Perpus
              <input name="nomorAnggota" value={memberNo} readOnly placeholder="Login dulu untuk nomor anggota" />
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
