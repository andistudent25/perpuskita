// ============================================================
// services/location.js — alamat rak setiap buku di perpustakaan.
// Lokasi dihitung deterministik dari id buku (hash sederhana),
// jadi buku yang sama selalu berada di rak yang sama.
// Zona A–D, rak 1–6 per zona, tingkat 1–3.
// ============================================================

export function shelfLocation(book) {
  const key = String(book?.id || book?.title || '');
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const zone = 'ABCD'[hash % 4];
  const rack = (Math.floor(hash / 4) % 6) + 1;
  const level = (Math.floor(hash / 24) % 3) + 1;
  return {
    zone,
    rack,
    level,
    code: `${zone}${rack}`,
    label: `Rak ${zone}${rack} · Tingkat ${level}`,
  };
}
