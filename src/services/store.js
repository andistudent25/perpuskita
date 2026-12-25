// ============================================================
// services/store.js — penyimpanan lokal bersama (sebelum database):
// pesanan, usulan buku, pengaturan perpustakaan, catatan aktivitas.
// Nanti semua ini pindah ke database + API, bentuk datanya sama.
// ============================================================
export function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
  syncToSupabase(key, value);
}

// Salin data ke database Supabase (pesanan & usulan) supaya
// terlihat dari perangkat lain dan oleh admin.
async function syncToSupabase(key, value) {
  try {
    const { supabase } = await import('./supabase.js');
    if (!supabase || !Array.isArray(value)) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    if (key === 'perpuskita-proposals') {
      for (const p of value.slice(0, 1)) {
        await supabase.from('proposals').insert({ title: p.judul, author: p.penulis,
          proposer: p.namaPengusul, reason: p.alasan || '', status: p.status || 'menunggu',
        });
      }
    }
    if (key === 'perpuskita-orders') {
      for (const o of value.slice(0, 1)) {
        await supabase.from('orders').insert({
          buyer: user.id, books: o.items || o.books || [], total: o.total || 0,
          status: o.status || 'menunggu',
        });
      }
    }
    if (key === 'perpuskita-custom-books') {
      for (const b of value.slice(0, 1)) {
        const { data: existing } = await supabase.from('books').select('id').eq('owner', user.id).eq('title', b.title).limit(1);
        if (existing?.length) { await supabase.from('books').update({ price: b.price || 0, status: b.status || 'posted', category: b.category || b.shelf || '' }).eq('id', existing[0].id); continue; }
        await supabase.from('books').insert({
          owner: user.id, title: b.title,
          author: b.author || b.authors?.[0] || '', category: b.category || b.shelf || '',
          price: b.price || 0, status: b.status || 'posted',
          
        });
      }
    }
    if (key === 'perpuskita-favorites') {
      await supabase.from('favorites').delete().eq('user_id', user.id);
      for (const b of value.slice(0, 100)) await supabase.from('favorites').insert({ user_id: user.id, book_id: String(b.id), book: b });
    }
    if (key === 'perpuskita-loans') {
      for (const l of value.slice(0, 1)) await supabase.from('loans').insert({ user_id: user.id, name: l.nama, nim: l.nim, books: l.books || [], due_at: l.tanggalKembali });
    }
    if (key === 'perpuskita-categories') {
      for (const name of value) await supabase.from('categories').upsert({ name });
    }
    if (key === 'perpuskita-reviews') {
      for (const [bookId, list] of Object.entries(value).slice(0, 20)) {
        for (const r of (list || []).slice(0, 5)) {
          await supabase.from('reviews').insert({
            book_id: String(bookId), user_id: user.id,
            stars: r.stars || 5, comment: r.comment || '',
          });
        }
      }
    }
    if (key === 'perpuskita-loans') {
      for (const l of value.slice(0, 1)) {
        await supabase.from('loans').insert({
          user_id: user.id,
          books: l.books || [], due_at: l.tanggalKembali || null,
          
        });
      }
    }
  } catch { /* offline: data lokal tetap aman */ }
}

export const ORDERS_KEY = 'perpuskita-orders';
export const PROPOSALS_KEY = 'perpuskita-proposals';
export const SETTINGS_KEY = 'perpuskita-settings';
export const ACTIVITY_KEY = 'perpuskita-activity';

export const DEFAULT_SETTINGS = {
  libraryName: 'PerpusKita',
  loanDays: 7,
  finePerDay: 1000,
  openHours: '08.00–20.00 WIB',
  announcement: '',
  maintenance: false,
};

export const CATEGORIES_KEY = 'perpuskita-categories';
export const DEFAULT_CATEGORIES = [
  'Pemrograman', 'Sains', 'Sejarah', 'Fiksi', 'Sastra', 'Koleksi Umum',
];
export function getCategories() {
  const saved = readJson(CATEGORIES_KEY, null);
  return Array.isArray(saved) && saved.length ? [...DEFAULT_CATEGORIES, ...saved.filter((c)=>!DEFAULT_CATEGORIES.includes(c))] : DEFAULT_CATEGORIES;
}

export const LOGIN_HISTORY_KEY = 'perpuskita-login-history';
export function recordLogin(user) {
  const history = readJson(LOGIN_HISTORY_KEY, []);
  history.unshift({
    name: user.name,
    email: user.email,
    role: user.role,
    at: new Date().toISOString(),
    device: navigator.userAgent.slice(0, 90),
  });
  writeJson(LOGIN_HISTORY_KEY, history.slice(0, 50));
  logActivity(user.name, `Masuk sebagai ${user.role}`);
}

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...readJson(SETTINGS_KEY, {}) };
}

export function logActivity(actor, action) {
  const log = readJson(ACTIVITY_KEY, []);
  log.unshift({ id: Date.now(), actor, action, at: new Date().toISOString() });
  writeJson(ACTIVITY_KEY, log.slice(0, 200));
}

export function addOrder(order) {
  const orders = readJson(ORDERS_KEY, []);
  orders.unshift(order);
  writeJson(ORDERS_KEY, orders);
}

export function addProposal(proposal) {
  const proposals = readJson(PROPOSALS_KEY, []);
  proposals.unshift(proposal);
  writeJson(PROPOSALS_KEY, proposals);
}

export const WAITLIST_KEY = 'perpuskita-waitlist';
export const COUPONS_KEY = 'perpuskita-coupons';
export function getWaitlist() { return readJson(WAITLIST_KEY, []); }
export function joinWaitlist(entry) {
  const list = getWaitlist();
  if (list.some((w) => w.bookId === entry.bookId && w.email === entry.email)) return list;
  const next = [...list, { ...entry, at: new Date().toISOString() }];
  writeJson(WAITLIST_KEY, next);
  return next;
}
export function getCoupons() { return readJson(COUPONS_KEY, []); }
export function saveCoupons(list) { writeJson(COUPONS_KEY, list); }
export function getOrders() { return readJson(ORDERS_KEY, []); }

export const EVENTS_KEY = 'perpuskita-events';
export const DONATIONS_KEY = 'perpuskita-donations';
export const DISCUSSIONS_KEY = 'perpuskita-discussions';
export function getEvents() { return readJson(EVENTS_KEY, []); }
export function saveEvents(list) { writeJson(EVENTS_KEY, list); }
export function getDonations() { return readJson(DONATIONS_KEY, []); }
export function addDonation(d) { const l = [...getDonations(), d]; writeJson(DONATIONS_KEY, l); return l; }
export function getDiscussions(bookId) { return readJson(DISCUSSIONS_KEY, []).filter((d) => d.bookId === bookId); }
export function addDiscussion(d) { const l = [...readJson(DISCUSSIONS_KEY, []), d]; writeJson(DISCUSSIONS_KEY, l); return l; }
