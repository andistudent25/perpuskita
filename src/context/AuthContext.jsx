// ============================================================
// context/AuthContext.jsx — akun & sesi login.
// Satu halaman login untuk user dan admin: peran (role) ditentukan
// dari akunnya, bukan dari halaman yang berbeda. Untuk sekarang
// akun tersimpan lokal di browser; nanti diganti database + API.
// ============================================================
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { recordLogin } from '../services/store.js';
import { supabase } from '../services/supabase.js';

const USERS_KEY = 'perpuskita-users';
const SESSION_KEY = 'perpuskita-session';

// Akun admin bawaan (demo) — nanti diganti akun admin dari database.


const AuthContext = createContext(null);

function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    const users = raw ? JSON.parse(raw) : [];
    return users;
  } catch {
    return [];
  }
}

export function AuthProvider({ children }) {
  const [users, setUsers] = useState(loadUsers);
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  });

  useEffect(() => { if (!supabase) return; supabase.auth.getSession().then(async ({data})=>{ if(!data.session?.user) return; const u=data.session.user; const {data:profile}=await supabase.from('profiles').select('*').eq('id',u.id).single(); const found={id:u.id,name:profile?.name||u.user_metadata?.name||u.email.split('@')[0],email:u.email,role:profile?.role||'user'}; setUsers((prev)=>[...prev.filter((x)=>x.id!==found.id),found]); setSession({userId:found.id}); }); }, []);
  useEffect(() => {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }, [users]);
  useEffect(() => {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  }, [session]);

  const user = useMemo(
    () => users.find((u) => u.id === session?.userId) || null,
    [users, session],
  );

  async function register({ name, email, password }) {
    if (supabase) {
      if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) {
        throw new Error('Kata sandi minimal 8 karakter, campuran huruf dan angka.');
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(), password,
        options: { data: { name: name.trim() }, captchaToken: window.__captchaToken || undefined },
      });
      if (error) throw new Error(error.message);
      if (data.user) {
        await supabase.from('profiles').upsert({
          id: data.user.id, name: name.trim(),
          email: email.trim().toLowerCase(), role: 'user',
        });
      }
      if (!data.session) {
        return { needsOtp: true, email: email.trim().toLowerCase(), name: name.trim() };
      }
      const newUser = { id: data.user.id, name: name.trim(), email: email.trim().toLowerCase(), role: 'user' };
      setUsers((prev) => [...prev.filter((u) => u.id !== newUser.id), newUser]);
      setSession({ userId: newUser.id });
      return newUser;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) {
      throw new Error('Kata sandi minimal 8 karakter, campuran huruf dan angka.');
    }
    const cleanEmail = email.trim().toLowerCase();
    if (users.some((u) => u.email === cleanEmail)) {
      throw new Error('Email sudah terdaftar. Silakan masuk.');
    }
    const newUser = {
      id: `user-${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      password,
      role: 'user', // pendaftar baru selalu user; admin hanya dari pengelola
    };
    setUsers((prev) => [...prev, newUser]);
    setSession({ userId: newUser.id });
    return newUser;
  }

  async function login({ email, password }) {
    if (supabase && true) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(), password,
        options: { captchaToken: window.__captchaToken || undefined },
      });
      if (error) throw new Error('Email atau kata sandi salah.');
      const { data: profile } = await supabase.from('profiles')
        .select('*').eq('id', data.user.id).single();
      const found = {
        id: data.user.id,
        name: profile?.name || data.user.user_metadata?.name || email.split('@')[0],
        email: data.user.email, role: profile?.role || 'user',
      };
      setUsers((prev) => [...prev.filter((u) => u.id !== found.id), found]);
      setSession({ userId: found.id });
      recordLogin(found);
      return found;
    }
    // Anti brute-force: 5 kali salah -> kunci 60 detik.
    const lockKey = 'perpuskita-login-lock';
    const lock = JSON.parse(localStorage.getItem(lockKey) || '{"fails":0,"until":0}');
    if (Date.now() < lock.until) {
      throw new Error(`Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((lock.until - Date.now()) / 1000)} detik.`);
    }
    const found = users.find(
      (u) => u.email === email.trim().toLowerCase() && u.password === password,
    );
    if (!found) {
      lock.fails += 1;
      if (lock.fails >= 5) { lock.until = Date.now() + 60_000; lock.fails = 0; }
      localStorage.setItem(lockKey, JSON.stringify(lock));
      throw new Error('Email atau kata sandi salah.');
    }
    localStorage.removeItem(lockKey);
    setSession({ userId: found.id });
    recordLogin(found);
    return found;
  }

  function updateProfile(patch) {
    if (!user) return;
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, ...patch } : u)));
  }

  function resetPassword(email, newPassword) {
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(newPassword)) {
      throw new Error('Kata sandi baru minimal 8 karakter, campuran huruf dan angka.');
    }
    const clean = email.trim().toLowerCase();
    if (!users.some((u) => u.email === clean)) {
      throw new Error('Email tidak terdaftar.');
    }
    setUsers((prev) => prev.map((u) =>
      u.email === clean ? { ...u, password: newPassword } : u));
  }

  async function verifyOtp({ email, token, name }) {
    const { data, error } = await supabase.auth.verifyOtp({
      email, token, type: 'signup',
    });
    if (error) throw new Error('Kode OTP salah atau sudah kedaluwarsa.');
    const found = { id: data.user.id, name: name || email.split('@')[0], email, role: 'user' };
    await supabase.from('profiles').upsert({ id: found.id, name: found.name, email, role: 'user' });
    setUsers((prev) => [...prev.filter((u) => u.id !== found.id), found]);
    setSession({ userId: found.id });
    recordLogin(found);
    return found;
  }

  function logout() {
    setSession(null);
  }

  const value = useMemo(
    () => ({ user, isAdmin: user?.role === 'admin', register, login, logout, updateProfile, resetPassword, verifyOtp }),
    [user, users],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
