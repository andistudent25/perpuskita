// services/pricing.js — SATU sumber harga & status gratis/berbayar.
// Kartu Produk, Pesanan Saya, QRIS, Meja Admin 3D, dan dashboard admin
// semuanya wajib memakai fungsi ini supaya harga tidak berbeda-beda.

function hashOf(value) {
  let hash = 0;
  for (const ch of String(value ?? '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}

// Harga dasar katalog Open Library: deterministik dari id buku.
export function basePrice(book) {
  return 45000 + (hashOf(book?.id || book?.title) % 29) * 5000; // Rp45.000–Rp185.000
}

// Harga yang masuk akal: 0 = gratis, >= Rp1.000 = berbayar.
// Nilai di antaranya (mis. override Rp1 dari data lama) dianggap
// tidak ada harga, bukan harga jual sungguhan.
export function sanePrice(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  if (n === 0) return 0;
  return n >= 1000 ? n : null;
}

// Gratis bila: override admin harga 0, buku DB/upload harga 0 / free=true,
// atau (katalog Open Library tanpa harga) sekitar 1 dari 3 buku dari id.
export function isFreeBook(book, override) {
  const overridePrice = sanePrice(override?.price);
  if (overridePrice != null) return overridePrice === 0;
  if (typeof book?.free === 'boolean') return book.free;
  const bookPrice = sanePrice(book?.price);
  if (bookPrice != null && book?.source !== 'openlibrary') return bookPrice === 0;
  if (bookPrice > 0) return false;
  return hashOf(book?.id || book?.title) % 997 % 3 === 0;
}

// Harga akhir yang dibayar pembeli. Override admin (harga + diskon %)
// selalu menang; lalu harga buku DB/upload; terakhir harga dasar katalog.
export function effectivePrice(book, override) {
  if (isFreeBook(book, override)) return 0;
  const overridePrice = sanePrice(override?.price);
  const bookPrice = sanePrice(book?.price);
  let price;
  if (overridePrice > 0) price = overridePrice;
  else if (bookPrice > 0) price = bookPrice;
  else price = basePrice(book);
  const discount = Math.min(90, Math.max(0, Number(override?.discount) || 0));
  if (discount > 0) price = Math.round((price * (100 - discount)) / 100 / 500) * 500;
  // Buku berbayar tidak pernah tampil di bawah Rp1.000.
  return Math.max(1000, Math.round(price));
}

export function formatRupiah(n) {
  return `Rp${Number(n || 0).toLocaleString('id-ID')}`;
}

// Tahun terbit yang masuk akal untuk ditampilkan; selain itu sembunyikan.
// Kategori modern (pemrograman/teknologi/sains/bisnis/desain) tidak
// mungkin terbit sebelum 1950 — tahun seperti itu dari data katalog
// (mis. Knuth 1922) disembunyikan. Buku klasik Fiksi/Sastra/Sejarah
// tetap menampilkan tahun lamanya.
const CLASSIC_CATEGORY = /fiksi|fiction|sastra|sejarah|history|novel|klasik|classic/i;
export function saneYear(year, category) {
  const y = Number(year);
  const now = new Date().getFullYear();
  if (!Number.isInteger(y) || y < 1450 || y > now + 1) return null;
  // Tahun <1950 hanya ditampilkan untuk kategori klasik yang
  // jelas; kategori modern/kosong (mis. Knuth 1922 di detail
  // tanpa kategori) disembunyikan.
  if (y < 1950 && !CLASSIC_CATEGORY.test(String(category || ''))) return null;
  return y;
}
