// ============================================================
// pages/ProposalPage.jsx — form usulan buku baru.
// Usulan disimpan ke database lewat services/db.js
// (createProposal); proposed_by diisi otomatis dari akun yang
// sedang masuk. Tidak ada salinan localStorage.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { createProposal } from '../services/db.js';

const EMPTY_FORM = { judul: '', penulis: '', penerbit: '', tahun: '', alasan: '', namaPengusul: '' };

// Pesan error dari db.js sudah Bahasa Indonesia; error lain yang
// tidak dikenal diganti pesan umum agar tidak tampil mentah.
function safeMessage(error, fallback) {
  const msg = String(error?.message || '');
  return /usulan|masuk|database|koneksi|izin|gagal|wajib/i.test(msg) ? msg : fallback;
}

export default function ProposalPage({ onToast, onCreated }) {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState('idle'); // idle|sending|success|error
  const [msg, setMsg] = useState('');
  const sendingRef = useRef(false);

  // Nama pengusul terisi otomatis dari akun, tetap bisa diubah.
  useEffect(() => {
    if (user?.name) {
      setForm((prev) => (prev.namaPengusul ? prev : { ...prev, namaPengusul: user.name }));
    }
  }, [user?.name]);

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (sendingRef.current) return;
    if (!user) {
      setStatus('error');
      setMsg('Masuk terlebih dahulu untuk mengirim usulan buku.');
      return;
    }
    if (!form.judul.trim() || !form.penulis.trim() || !form.namaPengusul.trim()) {
      setStatus('error');
      setMsg('Judul, penulis, dan nama pengusul wajib diisi.');
      return;
    }
    const year = form.tahun.trim() ? Number(form.tahun) : null;
    if (year != null && (!Number.isInteger(year) || year < 1450 || year > new Date().getFullYear() + 1)) {
      setStatus('error');
      setMsg('Tahun terbit tidak masuk akal. Periksa kembali.');
      return;
    }
    sendingRef.current = true;
    setStatus('sending');
    setMsg('');
    try {
      const row = await createProposal({
        title: form.judul.trim(),
        author: form.penulis.trim(),
        publisher: form.penerbit.trim(),
        year,
        reason: form.alasan.trim(),
        proposer: form.namaPengusul.trim(),
      });
      setStatus('success');
      setMsg(
        `Usulan "${form.judul.trim()}" terkirim dan menunggu ditinjau admin.` +
          (row?.id != null ? ` Nomor usulan: #${row.id}.` : ''),
      );
      setForm({ ...EMPTY_FORM, namaPengusul: user?.name || '' });
      onToast?.('Usulan buku terkirim, menunggu ditinjau admin');
      onCreated?.(row);
    } catch (error) {
      setStatus('error');
      setMsg(safeMessage(error, 'Usulan gagal terkirim. Coba lagi sebentar.'));
    } finally {
      sendingRef.current = false;
    }
  }

  return (
    <main className="container page-enter narrow">
      <h1>Usulan Buku</h1>
      <p>
        Buku yang kamu cari belum ada di perpustakaan? Usulkan di sini,
        petugas akan meninjau usulanmu untuk pengadaan berikutnya.
      </p>
      {!user && (
        <p className="form-error" role="alert">
          Masuk terlebih dahulu untuk mengirim usulan buku.
        </p>
      )}

      {status === 'success' ? (
        <div className="status-box status-success" role="status">
          <p className="status-emoji" aria-hidden="true">✓</p>
          <h2>Berhasil</h2>
          <p>{msg}</p>
          <button type="button" className="btn btn-primary" onClick={() => setStatus('idle')}>
            Usulkan Buku Lain
          </button>
        </div>
      ) : (
        <form className="card-form" onSubmit={handleSubmit}>
          <fieldset disabled={!user || status === 'sending'} style={{ border: 0, margin: 0, padding: 0, display: 'grid', gap: 'inherit' }}>
          <label>
            Judul buku *
            <input name="judul" value={form.judul} onChange={handleChange} placeholder="Judul buku yang diusulkan" />
          </label>
          <label>
            Penulis *
            <input name="penulis" value={form.penulis} onChange={handleChange} placeholder="Nama penulis" />
          </label>
          <label>
            Penerbit
            <input name="penerbit" value={form.penerbit} onChange={handleChange} placeholder="Nama penerbit (opsional)" />
          </label>
          <label>
            Tahun terbit
            <input name="tahun" type="number" inputMode="numeric" value={form.tahun} onChange={handleChange} placeholder="Contoh: 2024 (opsional)" />
          </label>
          <label>
            Alasan usulan
            <textarea
              name="alasan"
              value={form.alasan}
              onChange={handleChange}
              rows={4}
              placeholder="Kenapa buku ini perlu ada di perpustakaan?"
            />
          </label>
          <label>
            Nama pengusul *
            <input name="namaPengusul" value={form.namaPengusul} onChange={handleChange} placeholder="Nama kamu" />
          </label>
          {status === 'error' && (
            <p className="form-error" role="alert">{msg}</p>
          )}
          <button
            type="submit"
            className="btn btn-primary btn-large"
            disabled={status === 'sending' || !user}
          >
            {status === 'sending' ? 'Mengirim…' : 'Kirim Usulan'}
          </button>
          </fieldset>
        </form>
      )}
    </main>
  );
}
