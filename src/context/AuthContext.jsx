// Authentication is exclusively managed by Supabase Auth.
// No browser-stored passwords, client-side accounts, or client-trusted roles.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { recordLogin } from '../services/store.js';
import { supabase } from '../services/supabase.js';

const AuthContext = createContext(null);

function requireSupabase() {
  if (!supabase) throw new Error('Layanan autentikasi belum dikonfigurasi. Hubungi pengelola.');
  return supabase;
}

async function profileFor(authUser) {
  const client = requireSupabase();
  const { data, error } = await client.from('profiles')
    .select('id,name,email,role,photo_url')
    .eq('id', authUser.id)
    .maybeSingle();
  if (error) throw new Error('Profil akun tidak dapat diverifikasi.');
  // Missing profile defaults to a non-privileged role. Admin status is never
  // inferred from user_metadata, localStorage, URL parameters, or form input.
  return {
    id: authUser.id,
    name: data?.name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'Pengguna',
    email: authUser.email || '',
    role: data?.role === 'admin' ? 'admin' : 'user',
    photo: data?.photo_url || null,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Remove legacy client-side account/session stores from earlier insecure builds.
    try {
      localStorage.removeItem('perpuskita-users');
      localStorage.removeItem('perpuskita-session');
      localStorage.removeItem('perpuskita-login-lock');
    } catch { /* storage may be unavailable in privacy mode */ }
    if (!supabase) { setLoading(false); return undefined; }
    let alive = true;
    const hydrate = async (authUser) => {
      if (!authUser) { if (alive) setUser(null); return; }
      try {
        const profile = await profileFor(authUser);
        if (alive) setUser(profile);
      } catch {
        if (alive) setUser(null);
      }
    };
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      return hydrate(data.session?.user || null);
    }).catch(() => { if (alive) setUser(null); }).finally(() => {
      if (alive) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer Supabase queries outside the auth callback to avoid lock contention.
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
    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { name: cleanName }, captchaToken: window.__captchaToken || undefined },
    });
    if (error) throw new Error(error.message);
    // The database trigger creates a least-privilege profile (role=user).
    // Do not attempt client-side role/profile provisioning before email verification.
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
    if (error) throw new Error('Email atau kata sandi salah.');
    const found = await profileFor(data.user);
    setUser(found);
    recordLogin({ name: found.name, email: found.email, role: found.role });
    return found;
  }

  async function verifyOtp({ email, token }) {
    const client = requireSupabase();
    const { data, error } = await client.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) throw new Error('Kode OTP salah atau sudah kedaluwarsa.');
    const found = await profileFor(data.user);
    setUser(found);
    recordLogin(found);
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
      if (uploadError) throw new Error('Foto gagal diunggah. Periksa kebijakan Storage.');
      update.photo_url = client.storage.from('perpuskita-files').getPublicUrl(path).data.publicUrl;
    }
    if (patch.password) {
      if (!/^(?=.*[A-Za-z])(?=.*\d).{10,}$/.test(patch.password)) {
        throw new Error('Kata sandi minimal 10 karakter, mengandung huruf dan angka.');
      }
      const { error } = await client.auth.updateUser({ password: patch.password });
      if (error) throw new Error(error.message);
    }
    if (Object.keys(update).length) {
      const { error } = await client.from('profiles').update(update).eq('id', user.id);
      if (error) throw new Error('Profil gagal diperbarui.');
      setUser((current) => ({ ...current, ...(update.name ? { name: update.name } : {}), ...(update.photo_url ? { photo: update.photo_url } : {}) }));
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
    if (error) throw new Error(error.message);
  }

  async function resetPassword(email) {
    const client = requireSupabase();
    const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase());
    if (error) throw new Error(error.message);
  }

  const value = useMemo(() => ({
    user, loading, isAdmin: user?.role === 'admin', register, login, logout,
    updateProfile, changePassword, resetPassword, verifyOtp,
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
