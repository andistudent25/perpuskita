// ============================================================
// pages/AuthPage.jsx — halaman Masuk & Daftar, satu halaman
// untuk user dan admin. Setelah masuk, diarahkan ke dashboard
// sesuai peran akunnya.
// ============================================================
import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthPage({ mode, onNavigate, onToast }) {
  const { login, register, resetPassword, verifyOtp } = useAuth();
  const [tab, setTab] = useState(mode === 'register' ? 'register' : 'login');
  useEffect(() => { setTab(mode === 'register' ? 'register' : 'login'); setForgot(false); setError(''); }, [mode]);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [otpSent, setOtpSent] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [otpStep, setOtpStep] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendIn, setResendIn] = useState(60);
  const captchaRef = useRef(null);
  useEffect(() => {
    const key = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!key || !captchaRef.current) return;
    const render = () => window.turnstile?.render(captchaRef.current, { sitekey: key, callback: (t) => { window.__captchaToken = t; } });
    if (window.turnstile) render();
    else { const sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; sc.onload = render; document.head.appendChild(sc); }
  }, [forgot, tab]);
  useEffect(() => { if (!otpStep || resendIn <= 0) return; const t = setTimeout(() => setResendIn(resendIn - 1), 1000); return () => clearTimeout(t); }, [otpStep, resendIn]);
  const [caps, setCaps] = useState(false);
  const pwScore = [form.password.length >= 8, /[A-Za-z]/.test(form.password), /\d/.test(form.password), /[^A-Za-z0-9]/.test(form.password)].filter(Boolean).length;

  function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    // Animasi loading sebentar di tombol sebelum masuk dashboard.
    setTimeout(async () => {
      try {
        const account =
          tab === 'register' ? await register(form) : await login(form);
        if (account?.needsOtp) {
          setOtpStep(account); setResendIn(60);
          setLoading(false);
          onToast('Kode OTP terkirim ke email kamu');
          return;
        }
        onToast(
          account.role === 'admin'
            ? `Selamat datang, Admin ${account.name} `
            : `Selamat datang, ${account.name} `,
        );
        onNavigate('dashboard');
      } catch (err) {
        setError(err.message);
        setLoading(false);
      }
    }, 900);
  }

  return (
    <main className="page-enter auth-page">
      <div className="grand-hero-bg auth-bg" aria-hidden="true" />
      <div className="grand-hero-veil" aria-hidden="true" />
      <section className="auth-card">
        <div className="auth-logo-wrap">
          <img loading="lazy" src="/logo-perpuskita.svg" alt="Logo PerpusKita" width="64" height="64" />
          <p className="auth-kicker">PerpusKita</p>
        </div>
        <h1>{otpStep ? 'Verifikasi Email' : forgot ? 'Lupa Kata Sandi' : tab === 'login' ? 'Masuk' : 'Daftar Akun'}</h1>
        {otpStep && (
          <button type="button" className="auth-back" aria-label="Kembali ke halaman masuk"
            onClick={() => { setOtpStep(null); setTab('login'); setError(''); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          </button>
        )}
        {otpStep && (
          <form className="auth-form" onSubmit={async (e) => {
            e.preventDefault(); setError(''); setLoading(true);
            try {
              const account = await verifyOtp({ email: otpStep.email, token: otpCode.trim(), name: otpStep.name });
              onToast(`Selamat datang, ${account.name}`);
              onNavigate('dashboard');
            } catch (err) { setError(err.message); setLoading(false); }
          }}>
            <p className="book-meta">Kode OTP 8 digit terkirim ke {otpStep.email}. Periksa Gmail kamu.</p>
            <label>Kode OTP
              <input inputMode="numeric" maxLength={8} value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="12345678" required />
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary btn-large" disabled={loading}>
              {loading ? 'Memverifikasi…' : 'Verifikasi & Masuk'}
            </button>
            <button type="button" className="btn btn-ghost btn-large" disabled={resendIn > 0}
              onClick={async () => {
                const { supabase } = await import('../services/supabase.js');
                await supabase.auth.resend({ type: 'signup', email: otpStep.email });
                setResendIn(60);
                onToast('Kode OTP baru terkirim ke email kamu');
              }}>
              {resendIn > 0 ? `Kirim Ulang OTP (${resendIn} detik)` : 'Kirim Ulang OTP'}
            </button>
          </form>
        )}
        {!forgot && !otpStep && (<div className="auth-tabs" role="tablist">
          <button
            type="button"
            className={tab === 'login' ? 'auth-tab-active' : ''}
            onClick={() => { onNavigate('login'); setTab('login'); setError(''); }}
          >
            Masuk
          </button>
          <button
            type="button"
            className={tab === 'register' ? 'auth-tab-active' : ''}
            onClick={() => { onNavigate('register'); setTab('register'); setError(''); }}
          >
            Daftar
          </button>
        </div>)}
        {!forgot && !otpStep && (<form onSubmit={submit} className="auth-form">
          {tab === 'register' && (
            <label>
              Nama lengkap
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nama kamu"
                autoComplete="name"
              />
            </label>
          )}
          <label>
            Email
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="email@contoh.id"
              autoComplete="email"
            />
          </label>
          <label>
            Kata sandi
            <span className="pw-wrap">
            <input
              required
              type={showPw ? 'text' : 'password'}
              minLength={6}
              onKeyUp={(e) => setCaps(e.getModifierState?.('CapsLock'))}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={tab === 'register' ? 'Minimal 8 karakter, huruf + angka' : 'Kata sandi kamu'}
              autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
            />
            <button type="button" className="pw-eye" aria-label={showPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              onClick={() => setShowPw((v) => !v)}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
                <circle cx="12" cy="12" r="3" />
                {!showPw && <line x1="3" y1="3" x2="21" y2="21" />}
              </svg>
            </button>
            </span>
          </label>
          <div className="auth-extras">
            <label><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Ingat saya</label>
          </div>
          {caps && <p className="auth-error">Caps Lock menyala</p>}
          {tab === 'register' && (
            <div className="auth-strength">
              <progress value={pwScore} max={4} style={{ width: '100%' }} />
            </div>
          )}
          {error && <p className="auth-error">{error}</p>}
          <div ref={captchaRef} className="center" />
            <button
            type="submit"
            className={`btn btn-primary auth-submit ${loading ? 'auth-loading' : ''}`}
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="auth-spinner" aria-hidden="true" />
                {tab === 'login' ? 'Memproses Masuk…' : 'Memproses Daftar…'}
              </>
            ) : tab === 'login' ? (
              'Masuk'
            ) : (
              'Daftar'
            )}
          </button>
        </form>)}
        {tab === 'login' && !forgot && (
          <p className="auth-note">
            <button type="button" className="link-btn"
              onClick={() => { setForgot(true); setError(''); }}>
              Lupa kata sandi?
            </button>
          </p>
        )}
        {forgot && (
          <form
            className="auth-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              try {
                const { supabase } = await import('../services/supabase.js');
                if (!otpSent) {
                  const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim().toLowerCase(), { captchaToken: window.__captchaToken || undefined });
                  if (error) throw new Error(error.message);
                  setOtpSent('sent');
                  onToast(`Kode OTP terkirim ke ${form.email}. Periksa Gmail kamu.`);
                  return;
                }
                const { error } = await supabase.auth.verifyOtp({
                  email: form.email.trim().toLowerCase(), token: otpInput.trim(), type: 'recovery',
                });
                if (error) throw new Error('Kode OTP salah atau kedaluwarsa.');
                const { error: updErr } = await supabase.auth.updateUser({ password: newPassword });
                if (updErr) throw new Error(updErr.message);
                setForgot(false); setOtpSent(''); setOtpInput(''); setNewPassword('');
                onToast('Kata sandi berhasil diganti ✓ Silakan masuk.');
              } catch (err) { setError(err.message); }
            }}
          >
            <label>Email terdaftar
              <input required type="email" value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="email@contoh.id" autoComplete="email" />
            </label>
            {otpSent && (
              <>
                <label>Kode OTP dari Gmail
                  <input required inputMode="numeric" maxLength={8} value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="8 digit kode OTP" autoComplete="one-time-code" />
                </label>
                <label>Kata sandi baru
                  <input required type="password" minLength={8} value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter, huruf + angka"
                    autoComplete="new-password" />
                </label>
              </>
            )}
            {error && <p className="auth-error">{error}</p>}
            <div ref={captchaRef} className="center" />
            <button type="submit" className="btn btn-primary auth-submit">
              {otpSent ? 'Ganti Kata Sandi' : 'Kirim Kode OTP'}
            </button>
            <button type="button" className="link-btn"
              onClick={() => { setForgot(false); setOtpSent(''); setError(''); }}>
              Kembali ke Masuk
            </button>
          </form>
        )}
        {!forgot && (
          <button type="button" className="btn btn-ghost auth-submit"
            onClick={() => onToast('Masuk Google aktif sesudah database Supabase ')}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
            Masuk dengan Google
          </button>
        )}
      </section>
    </main>
  );
}
