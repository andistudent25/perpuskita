// ============================================================
// pages/ProposalPage.jsx — form usulan buku baru (POST).
// Mahasiswa mengusulkan buku yang belum ada di perpustakaan.
// Pola sama dengan form peminjaman: controlled inputs,
// validasi, status sending/success/error. (M9 + M11)
// ============================================================
import { useState } from 'react';
import { postForm } from '../services/api.js';
import { addProposal, logActivity } from '../services/store.js';

export default function ProposalPage({ onToast }) {
  const [form, setForm] = useState({
    judul: '',
    penulis: '',
    penerbit: '',
    alasan: '',
    namaPengusul: '',
  });
  const [status, setStatus] = useState('idle'); // idle|sending|success|error
  const [msg, setMsg] = useState('');

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.judul.trim() || !form.penulis.trim() || !form.namaPengusul.trim()) {
      setStatus('error');
      setMsg('Judul, penulis, dan nama pengusul wajib diisi.');
      return;
    }
    setStatus('sending');
    try {
      const res = await postForm({ type: 'usulan-buku', ...form });
      addProposal({
        id: res.id,
        ...form,
        status: 'menunggu',
        at: new Date().toISOString(),
      });
      logActivity(form.namaPengusul, `Mengusulkan buku “${form.judul}”`);
      setStatus('success');
      setMsg(`Usulan "${form.judul}" terkirim. Nomor usulan: #${res.id}. Terima kasih!`);
      setForm({ judul: '', penulis: '', penerbit: '', alasan: '', namaPengusul: '' });
      onToast('Usulan buku terkirim');
    } catch (err) {
      setStatus('error');
      setMsg(err.message);
    }
  }

  return (
    <main className="container page-enter narrow">
      <h1>Usulan Buku</h1>
      <p>
        Buku yang kamu cari belum ada di perpustakaan? Usulkan di sini,
        petugas akan meninjau usulanmu untuk pengadaan berikutnya.
      </p>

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
            disabled={status === 'sending'}
          >
            {status === 'sending' ? 'Mengirim…' : 'Kirim Usulan'}
          </button>
        </form>
      )}
    </main>
  );
}
