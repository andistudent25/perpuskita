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
}

// Local-only UI preferences and temporary drafts are intentionally not
// mirrored implicitly to Supabase. Persisted transactions must use explicit,
// authenticated service calls to avoid replaying stale arrays and duplicates.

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
