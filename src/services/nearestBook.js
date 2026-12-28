// services/nearestBook.js — pemilihan buku terdekat (murni, tanpa Three.js).
//
// Dipakai panel baca 3D supaya klik rak / tombol Ambil tidak lagi
// bergantung pada sinar bidik yang persis mengenai punggung buku
// yang tipis. Aturan utamanya sederhana dan bisa diunit-test:
// buku terdekat di dalam radius menang.
//
// - origin:    posisi kamera / titik kena ray {x,y,z} atau [x,y,z]
// - direction: arah pandang opsional {x,y,z} atau [x,y,z]. Secara
//              bawaan TIDAK ada syarat dot ketat (minDot = -1),
//              jadi buku di samping kamera tetap terpilih selama
//              masih dalam radius. Pemanggil boleh memberi minDot
//              longgar (mis. -0.35) bila ingin menyaring buku yang
//              jauh di belakang, tanpa mengulang kegagalan lama
//              dot >= 0.8 yang membuat Ambil terasa mati.
// - books:     daftar {id, position, ...} — item dikembalikan apa
//              adanya, jadi pemanggil boleh menitipkan mesh di item.
// - radius:    jarak maksimum inklusif (bawaan 4.5 untuk Ambil).
//
// Mengembalikan item buku terdekat, atau null bila daftar kosong /
// semua buku di luar radius / posisi tidak valid.

function toVec(value) {
  if (Array.isArray(value)) {
    const [x, y, z] = value;
    return [Number(x), Number(y), Number(z)];
  }
  if (value && typeof value === 'object') {
    return [Number(value.x), Number(value.y), Number(value.z)];
  }
  return [NaN, NaN, NaN];
}

function isFiniteVec([x, y, z]) {
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z);
}

export function findNearestBook({
  origin,
  direction = null,
  books = [],
  radius = 4.5,
  minDot = -1,
} = {}) {
  const o = toVec(origin);
  const limit = Number(radius);
  if (!isFiniteVec(o) || !Number.isFinite(limit) || limit < 0) return null;
  if (!Array.isArray(books) || books.length === 0) return null;

  // Arah pandang hanya dipakai bila minDot benar-benar menyaring
  // (lebih besar dari -1) dan arahnya valid.
  const dotLimit = Number(minDot);
  let dir = null;
  if (direction && Number.isFinite(dotLimit) && dotLimit > -1) {
    const d = toVec(direction);
    const len = Math.hypot(d[0], d[1], d[2]);
    if (isFiniteVec(d) && len > 0) dir = [d[0] / len, d[1] / len, d[2] / len];
  }

  let best = null;
  let bestDist = Infinity;
  for (const book of books) {
    if (!book) continue;
    const p = toVec(book.position);
    if (!isFiniteVec(p)) continue;
    const dx = p[0] - o[0];
    const dy = p[1] - o[1];
    const dz = p[2] - o[2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist > limit || dist >= bestDist) continue;
    if (dir && dist > 0) {
      const dot = (dx * dir[0] + dy * dir[1] + dz * dir[2]) / dist;
      if (dot < dotLimit) continue;
    }
    best = book;
    bestDist = dist;
  }
  return best;
}

export default findNearestBook;
