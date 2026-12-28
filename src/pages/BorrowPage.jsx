// ============================================================
// pages/BorrowPage.jsx — Daftar Pinjam + Pinjaman Saya.
// Peminjaman disimpan ke database (addLoan dari BorrowContext);
// nomor pinjaman dan tanggal kembali berasal dari database.
// Denda: tombol Bayar membuka QRIS, Sudah Scan meminta
// verifikasi admin (Menunggu Verifikasi Admin, BUKAN lunas).
// Form terkendali (controlled inputs, M9) dengan status kirim:
// idle -> sending -> success/error.
// ============================================================
import { useEffect, useState } from 'react';
import { coverUrl } from '../services/api.js';
import useSettings from '../hooks/useSettings.js';
import { useBorrow, loanFine, formatRupiah } from '../context/BorrowContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState } from '../components/StatusViews.jsx';
import AppDialog from '../components/AppDialog.jsx';
import MemberCard from '../components/MemberCard.jsx';
import { successSound } from '../services/sounds.js';
import { loanDueLabel } from '../utils/daysRemaining.js';
function formatTanggal(iso) {
  return new Date(iso).toLocaleDateString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}

export default function BorrowPage({ onNavigate, onToast }) {
  const {
    items, removeBook, clearBooks,
    loans, loansLoading, loansError, refreshLoans,
    addLoan, extendLoan, returnLoan, requestFineVerification,
  } = useBorrow();
  const { user } = useAuth();
  const memberNo = user ? 'PK-' + Math.abs([...String(user.email || user.id || '')].reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)).toString().padStart(8, '0').slice(0, 8) : '';
  const settings = useSettings();
  const loanDays = Number(settings.loanDays) || 14;
  const [form, setForm] = useState({ nama: '' });
  const [sendStatus, setSendStatus] = useState('idle'); // idle|sending|success|error
  const [sendMsg, setSendMsg] = useState('');
  const [lastLoan, setLastLoan] = useState(null);
  const [busyLoan, setBusyLoan] = useState(''); // `${id}:${aksi}` yang sedang berjalan
  const [fineLoan, setFineLoan] = useState(null); // pinjaman yang dendanya dibayar via QRIS
  const [fineBusy, setFineBusy] = useState(false);
  const [fineError, setFineError] = useState('');

  useEffect(() => {
    if (user?.name) setForm((prev) => (prev.nama ? prev : { nama: user.name }));
  }, [user?.name]);

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) {
      setSendStatus('error');
      setSendMsg('Masuk terlebih dahulu untuk mengajukan peminjaman.');
      return;
    }
    if (!form.nama.trim() || !memberNo) {
      setSendStatus('error');
      setSendMsg('Nama dan nomor anggota wajib diisi.');
      return;
    }
    if (items.length === 0) {
      setSendStatus('error');
      setSendMsg('Daftar pinjam masih kosong. Pilih buku dulu dari Produk.');
      return;
    }
    if (items.length > 3) {
      setSendStatus('error');
      setSendMsg('Maksimal pinjam 3 buku dalam satu pengajuan. Kurangi daftar pinjam dulu.');
      return;
    }
    setSendStatus('sending');
    try {
      const loan = await addLoan({ nama: form.nama.trim(), nim: memberNo, books: items });
      setLastLoan(loan);
      setSendStatus('success');
      setSendMsg(
        `Peminjaman tersimpan. Nomor pinjaman: #${loan.id}. ` +
          `Tanggal kembali: ${formatTanggal(loan.tanggalKembali)}. ` +
          'Tunjukkan kartu anggota digital ini ke petugas perpustakaan.',
      );
      successSound();
      clearBooks();
      onToast(`Pinjaman #${loan.id} tersimpan, kembali ${formatTanggal(loan.tanggalKembali)}`);
    } catch (err) {
      setSendStatus('error');
      setSendMsg(err?.message || 'Peminjaman gagal disimpan. Coba lagi sebentar.');
    }
  }

  async function handleExtend(loan) {
    setBusyLoan(`${loan.id}:extend`);
    try {
      const updated = await extendLoan(loan.id);
      onToast(`Pinjaman #${loan.id} diperpanjang, kembali ${formatTanggal(updated.tanggalKembali)}`);
    } catch (err) {
      onToast(err?.message || 'Pinjaman gagal diperpanjang. Coba lagi sebentar.');
    } finally {
      setBusyLoan('');
    }
  }

  async function handleReturn(loan) {
    setBusyLoan(`${loan.id}:return`);
    try {
      await returnLoan(loan.id);
      onToast(`Pinjaman #${loan.id} ditandai sudah dikembalikan`);
    } catch (err) {
      onToast(err?.message || 'Pengembalian gagal disimpan. Coba lagi sebentar.');
    } finally {
      setBusyLoan('');
    }
  }

  // Sudah Scan QRIS denda -> minta verifikasi admin, bukan lunas.
  async function handleFineScanned() {
    if (!fineLoan || fineBusy) return;
    setFineBusy(true);
    setFineError('');
    try {
      await requestFineVerification(fineLoan, loanFine(fineLoan));
      const id = fineLoan.id;
      setFineLoan(null);
      onToast(`Pembayaran denda pinjaman #${id}: Menunggu Verifikasi Admin`);
    } catch (err) {
      setFineError(err?.message || 'Pembayaran denda belum tercatat. Coba lagi sebentar.');
    } finally {
      setFineBusy(false);
    }
  }

  const loansSection = (loansLoading || loansError || loans.length > 0) && (
    <section aria-label="Pinjaman saya" className="loans">
      <h2>Pinjaman Saya</h2>
      {loansLoading && loans.length === 0 && (
        <p className="book-meta" role="status">Memuat pinjaman dari database…</p>
      )}
      {loansError && (
        <p className="form-error" role="alert">
          {loansError}{' '}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => refreshLoans().catch(() => { /* pesan tampil di loansError */ })}
          >
            Coba Lagi
          </button>
        </p>
      )}
      {loans.length > 0 && (
        <div style={{ overflowX: 'auto' }}><table className="admin-table loans-table">
          <thead><tr><th>No</th><th>Judul Buku</th><th>Nomor Anggota</th><th>Tanggal Kembali</th><th>Status</th><th>Denda</th><th>Aksi</th></tr></thead>
          <tbody>{loans.map((loan, i) => {
            const fine = loanFine(loan);
            const menungguVerifikasi = loan.fineStatus === 'menunggu_verifikasi';
            const status = loan.returned
              ? 'Sudah dikembalikan'
              : loanDueLabel(loan.tanggalKembali);
            return (
              <tr key={loan.id}>
                <td style={{ textAlign: 'center' }}>{i + 1}</td>
                <td>{(loan.books || []).map((b) => b.title).join(' · ')}</td>
                <td>{loan.nim}</td>
                <td>{new Date(loan.tanggalKembali).toLocaleDateString('id-ID')}</td>
                <td>{status}</td>
                <td>
                  {fine ? formatRupiah(fine) : 'Rp0'}
                  {menungguVerifikasi && fine > 0 ? <><br /><small>Menunggu Verifikasi Admin</small></> : null}
                  {loan.fineStatus === 'lunas' ? <><br /><small>Denda lunas</small></> : null}
                </td>
                <td><span className="admin-user-actions" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                  {fine > 0 && !menungguVerifikasi && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => { setFineError(''); setFineLoan(loan); }}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="6" /><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M13 10h1v4" /></svg> Bayar
                    </button>
                  )}
                  {!loan.returned && (
                    <>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        title={loan.diperpanjang ? 'Sudah pernah diperpanjang' : `Perpanjang ${loanDays} hari`}
                        aria-label={`Perpanjang pinjaman nomor ${loan.id}`}
                        disabled={loan.diperpanjang || busyLoan !== ''}
                        onClick={() => handleExtend(loan)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></svg>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        title="Tandai sudah dikembalikan"
                        aria-label={`Tandai pinjaman nomor ${loan.id} sudah dikembalikan`}
                        disabled={busyLoan !== ''}
                        onClick={() => handleReturn(loan)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5" /></svg>
                      </button>
                    </>
                  )}
                </span></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </section>
  );

  const fineDialog = fineLoan && (
    <AppDialog label="Pembayaran denda QRIS" onClose={() => { if (!fineBusy) setFineLoan(null); }}>
      <div className="qris-modal-card">
        <h2>Bayar Denda Pinjaman #{fineLoan.id}</h2>
        <p className="cart-total">{formatRupiah(loanFine(fineLoan))}</p>
        <img src="/qris-perpuskita.png" alt="QRIS PerpusKita" style={{ width: 240, maxWidth: '100%' }} />
        <p className="book-meta">
          Pindai QRIS di atas, lalu tekan Sudah Scan. Pembayaran
          berstatus Menunggu Verifikasi Admin sampai admin mengeceknya.
        </p>
        {fineError && <p className="form-error" role="alert">{fineError}</p>}
        <button type="button" className="btn btn-primary" disabled={fineBusy} onClick={handleFineScanned}>
          {fineBusy ? 'Mencatat…' : 'Sudah Scan — Menunggu Verifikasi Admin'}
        </button>
        <button type="button" className="btn btn-ghost" disabled={fineBusy} onClick={() => setFineLoan(null)}>
          Batal
        </button>
      </div>
    </AppDialog>
  );

  if (items.length === 0 && sendStatus !== 'success') {
    return (
      <main className="container page-enter">
        <h1>Daftar Pinjam</h1>
        {loans.length === 0 && !loansLoading && !loansError ? (<>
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
        {fineDialog}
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
          {lastLoan && <MemberCard loan={{ ...lastLoan, nomor: lastLoan.id }} />}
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
                    <span>{(book.authors || []).join(', ') || 'Penulis tidak diketahui'}</span>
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
            <p className="book-meta">
              Tanggal pinjam hari ini, masa pinjam {loanDays} hari.
              Tanggal kembali ditentukan saat pengajuan tersimpan.
            </p>
            {sendStatus === 'error' && (
              <p className="form-error" role="alert">{sendMsg}</p>
            )}
            <button
              type="submit"
              className="btn btn-primary btn-large"
              disabled={sendStatus === 'sending'}
            >
              {sendStatus === 'sending' ? 'Menyimpan…' : 'Ajukan Peminjaman'}
            </button>
          </form>
        </div>
      )}
      {loansSection}
      {fineDialog}
    </main>
  );
}
