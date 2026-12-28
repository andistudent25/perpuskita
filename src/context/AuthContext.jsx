// Autentikasi hanya lewat Supabase Auth. Tidak ada kata sandi di browser,
// akun lokal, atau peran yang dipercaya dari sisi klien: pendaftar selalu
// berperan "user" (trigger database), admin hanya dinaikkan di database.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isBlockedStatus, signedFileUrl } from '../services/db.js';
import { supabase } from '../services/supabase.js';

const AuthContext = createContext(null);
export const BLOCKED_MESSAGE = 'Akunmu diblokir admin. Hubungi pengelola perpustakaan untuk membuka blokir.';

function requireSupabase() {
  if (!supabase) throw new Error('Layanan autentikasi belum dikonfigurasi. Hubungi pengelola.');
  return supabase;
}

// Pesan error Supabase diterjemahkan; pesan mentah tidak pernah ditampilkan.
function friendlyAuthError(error, fallback) {
  console.error('[auth]', error);
  const msg = String(error?.message || '');
  if (/already registered|already exists|user already/i.test(msg)) {
    return new Error('Email ini sudah terdaftar. Silakan masuk atau pakai email lain.');
  }
  if (/password.*(weak|short|least)|weak password/i.test(msg)) {
    return new Error('Kata sandi terlalu lemah. Minimal 10 karakter, mengandung huruf dan angka.');
  }
  if (/rate limit|too many/i.test(msg)) {
    return new Error('Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.');
  }
  if (/captcha/i.test(msg)) {
    return new Error('Verifikasi keamanan belum selesai. Selesaikan captcha lalu coba lagi.');
  }
  if (/invalid.*email|email.*invalid/i.test(msg)) return new Error('Format email tidak valid.');
  if (/failed to fetch|network/i.test(msg)) {
    return new Error('Koneksi gagal. Periksa internet lalu coba lagi.');
  }
  if (/same password|different from the old/i.test(msg)) {
    return new Error('Kata sandi baru harus berbeda dari kata sandi lama.');
  }
  return new Error(fallback);
}

async function photoUrlFor(photoPath) {
  if (!photoPath) return null;
  const text = String(photoPath);
  // Foto lama berupa URL publik bucket privat: ubah jadi signed URL.
  // URL eksternal non-bucket dibiarkan; path Storage ditandatangani.
  if (/^https?:\/\//i.test(text) && !text.includes('/perpuskita-files/')) return text;
  return signedFileUrl(text);
}

async function profileFor(authUser) {
  const client = requireSupabase();
  // Toleran kolom: coba lengkap (status/nim), mundur ke subset bila
  // kolomnya belum ada di database.
  let { data, error } = await client.from('profiles')
    .select('id,name,email,role,status,photo_url,nim')
    .eq('id', authUser.id)
    .maybeSingle();
  if (error) {
    console.warn('[auth] profil lengkap gagal, coba subset:', error.message);
    ({ data, error } = await client.from('profiles')
      .select('id,name,email,role,photo_url')
      .eq('id', authUser.id)
      .maybeSingle());
  }
  if (error) throw new Error('Profil akun tidak dapat diverifikasi. Coba masuk lagi.');
  if (isBlockedStatus(data?.status)) {
    await client.auth.signOut().catch(() => {});
    throw new Error(BLOCKED_MESSAGE);
  }
  // Profil belum ada -> peran paling rendah. Admin tidak pernah ditebak
  // dari user_metadata, localStorage, URL, atau isian form.
  return {
    id: authUser.id,
    name: data?.name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'Pengguna',
    email: data?.email || authUser.email || '',
    role: data?.role === 'admin' ? 'admin' : 'user',
    status: data?.status || 'active',
    nim: data?.nim || '',
    photoPath: data?.photo_url || null,
    photo: await photoUrlFor(data?.photo_url),
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const blockedNotifiedFor = useRef(null);

  useEffect(() => {
    // Bersihkan penyimpanan akun/sesi lokal dari versi lama yang tidak aman.
    try {
      localStorage.removeItem('perpuskita-users');
      localStorage.removeItem('perpuskita-session');
      localStorage.removeItem('perpuskita-login-lock');
    } catch { /* storage mungkin tidak tersedia di mode privat */ }
    if (!supabase) { setLoading(false); return undefined; }
    let alive = true;
    const hydrate = async (authUser) => {
      if (!authUser) { if (alive) setUser(null); return; }
      try {
        const profile = await profileFor(authUser);
        if (alive) { setUser(profile); setAuthError(''); }
      } catch (error) {
        if (!alive) return;
        setUser(null);
        // Sesi yang dipulihkan ternyata diblokir: beri tahu lewat toast App.
        if (error?.message === BLOCKED_MESSAGE && blockedNotifiedFor.current !== authUser.id) {
          blockedNotifiedFor.current = authUser.id;
          setAuthError(BLOCKED_MESSAGE);
          window.dispatchEvent(new CustomEvent('perpuskita-auth-error', { detail: BLOCKED_MESSAGE }));
        }
      }
    };
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      return hydrate(data.session?.user || null);
    }).catch(() => { if (alive) setUser(null); }).finally(() => {
      if (alive) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      // Tunda query Supabase di luar callback auth agar tidak berebut kunci.
      Promise.resolve().then(() => hydrate(session?.user || null));
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  async function register({ name, email, password }) {
    const client = requireSupabase();
    if (!/^(?=.*[A-Za-z])(?=.*\d).{10,}$/.test(password)) {
      throw new Error('Kata sandi minimal 10 karakter, mengandung huruf dan angka.');
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    // Hanya nama di metadata: peran tidak pernah dikirim dari klien,
    // trigger database membuat profil role=user untuk semua pendaftar.
    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { name: cleanName }, captchaToken: window.__captchaToken || undefined },
    });
    if (error) throw friendlyAuthError(error, 'Pendaftaran gagal. Coba lagi sebentar.');
    if (!data.session) return { needsOtp: true, email: cleanEmail, name: cleanName };
    const found = await profileFor(data.user);
    setUser(found);
    return found;
  }

  async function login({ email, password }) {
    const client = requireSupabase();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(), password,
      options: { captchaToken: window.__captchaToken || undefined },
    });
    if (error) throw friendlyAuthError(error, 'Email atau kata sandi salah.');
    // profileFor melempar pesan blokir (dan signOut) bila status diblokir.
    const found = await profileFor(data.user);
    setUser(found);
    setAuthError('');
    return found;
  }

  async function verifyOtp({ email, token }) {
    const client = requireSupabase();
    const { data, error } = await client.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) throw new Error('Kode OTP salah atau sudah kedaluwarsa.');
    const found = await profileFor(data.user);
    setUser(found);
    setAuthError('');
    return found;
  }

  async function logout() {
    const client = requireSupabase();
    const { error } = await client.auth.signOut();
    if (error) throw new Error('Tidak dapat mengakhiri sesi. Silakan coba lagi.');
    setUser(null);
  }

  async function updateProfile(patch) {
    if (!user) throw new Error('Sesi pengguna tidak ditemukan.');
    const client = requireSupabase();
    const update = {};
    if (typeof patch.name === 'string') update.name = patch.name.trim().slice(0, 100);
    if (typeof patch.photo === 'string' && patch.photo.startsWith('data:image/')) {
      const match = patch.photo.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) throw new Error('Format foto harus PNG, JPEG, atau WebP.');
      const raw = atob(match[2]);
      if (raw.length > 2 * 1024 * 1024) throw new Error('Ukuran foto maksimal 2 MB.');
      const bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0));
      const blob = new Blob([bytes], { type: match[1] });
      const extension = match[1].split('/')[1] === 'jpeg' ? 'jpg' : match[1].split('/')[1];
      const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await client.storage.from('perpuskita-files').upload(path, blob, {
        contentType: match[1], upsert: false, cacheControl: '3600',
      });
      if (uploadError) throw new Error('Foto gagal diunggah. Coba lagi sebentar.');
      // Bucket privat: simpan PATH saja, tampilkan lewat signed URL.
      update.photo_url = path;
    }
    if (patch.password) {
      if (!/^(?=.*[A-Za-z])(?=.*\d).{10,}$/.test(patch.password)) {
        throw new Error('Kata sandi minimal 10 karakter, mengandung huruf dan angka.');
      }
      const { error } = await client.auth.updateUser({ password: patch.password });
      if (error) throw friendlyAuthError(error, 'Kata sandi gagal diubah. Coba lagi.');
    }
    if (Object.keys(update).length) {
      const { error } = await client.from('profiles').update(update).eq('id', user.id);
      if (error) throw new Error('Profil gagal diperbarui. Coba lagi.');
      const photo = update.photo_url ? await photoUrlFor(update.photo_url) : undefined;
      setUser((current) => (current ? {
        ...current,
        ...(update.name ? { name: update.name } : {}),
        ...(update.photo_url ? { photo, photoPath: update.photo_url } : {}),
      } : current));
    }
  }

  async function changePassword({ currentPassword, newPassword }) {
    if (!user) throw new Error('Sesi pengguna tidak ditemukan.');
    if (!/^(?=.*[A-Za-z])(?=.*\d).{10,}$/.test(newPassword)) {
      throw new Error('Kata sandi baru minimal 10 karakter, mengandung huruf dan angka.');
    }
    const client = requireSupabase();
    const { error: verifyError } = await client.auth.signInWithPassword({
      email: user.email, password: currentPassword,
    });
    if (verifyError) throw new Error('Kata sandi lama tidak cocok.');
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) throw friendlyAuthError(error, 'Kata sandi gagal diubah. Coba lagi.');
  }

  async function resetPassword(email) {
    const client = requireSupabase();
    const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase());
    if (error) throw friendlyAuthError(error, 'Tautan atur ulang gagal dikirim. Coba lagi.');
  }

  const value = useMemo(() => ({
    user, loading, authError, isAdmin: user?.role === 'admin', register, login, logout,
    updateProfile, changePassword, resetPassword, verifyOtp,
  }), [user, loading, authError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
