// ============================================================
// utils/daysRemaining.js — sisa hari menuju tenggat pinjaman.
// Dihitung dari selisih TANGGAL KALENDER LOKAL, bukan selisih
// milidetik: jam pada tanggal tenggat dan jam sekarang tidak
// ikut menentukan hasil. Contoh: pinjam hari ini pukul 19.33
// dengan masa 14 hari -> tenggat 14 hari lagi (bukan 15),
// tenggat besok = 1, tenggat hari ini = 0, lewat kemarin = -1.
// Fungsi murni: `now` bisa disuntik untuk pengujian.
// ============================================================

function localDateOnly(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  // Date.UTC hanya dipakai sebagai wadah tanggal lokal supaya
  // selisihnya bebas dari pergeseran DST/zona waktu.
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysRemaining(due, now = new Date()) {
  const dueDay = localDateOnly(due);
  const today = localDateOnly(now);
  if (dueDay == null || today == null) return null;
  return Math.round((dueDay - today) / 86400000);
}

export const daysUntil = daysRemaining;

export function loanDueLabel(due, now = new Date()) {
  const left = daysRemaining(due, now);
  if (left == null) return '';
  if (left < 0) return `Terlambat ${Math.abs(left)} hari`;
  if (left === 0) return 'Kembali hari ini';
  return `${left} hari lagi`;
}
