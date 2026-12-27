import { withRequestTimeout } from '../../src/utils/requestTimeout.js';

async function simulate(signal) {
  const mode = sessionStorage.getItem('catalog-fixture-mode');
  if (mode === 'error') throw new Error('Simulasi gagal jaringan');
  if (mode === 'timeout') return withRequestTimeout(() => new Promise(() => {}), { signal, timeoutMs: 150 });
  if (mode === 'slow') return withRequestTimeout(s => new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 1200);
    s.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('Dibatalkan')); }, { once: true });
  }), { signal });
  if (signal?.aborted) throw new Error('Dibatalkan');
}
const subjects = {
  programming: ['Pemrograman Uji'], science: ['Sains Uji', 'Fiksi Uji'],
  history: ['Sejarah Uji'], fiction: ['Fiksi Uji'], business: ['Bisnis Uji'], art: ['Seni Uji'],
};
const books = subject => (subjects[subject] || ['Pencarian Uji']).map((title, i) => ({
  id: subject + i, title, authors: ['Penulis Uji'],
  subjects: title === 'Sains Uji' ? ['Physics'] : title === 'Fiksi Uji' ? ['Science fiction'] : [],
}));
export async function searchBooks(query, _limit, { signal } = {}) {
  await simulate(signal);
  if (sessionStorage.getItem('catalog-fixture-mode') === 'empty') return [];
  await new Promise(resolve => setTimeout(resolve, query === 'subject:science' ? 1200 : 50));
  return books(query === 'subject:science' ? 'science' : query);
}
export async function fetchBooksBySubject(subject, _limit, { signal } = {}) {
  await simulate(signal);
  if (sessionStorage.getItem('catalog-fixture-mode') === 'empty') return [];
  await new Promise(resolve => setTimeout(resolve, 50));
  return books(subject);
}
export const coverUrl = () => '';
