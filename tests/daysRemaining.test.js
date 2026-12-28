import test from 'node:test';
import assert from 'node:assert/strict';
import { daysRemaining, daysUntil, loanDueLabel } from '../src/utils/daysRemaining.js';

// Semua tanggal dibangun sebagai waktu lokal (tahun, bulan-1, tanggal, jam)
// supaya hasil tidak bergantung zona waktu mesin penguji.
const now = new Date(2026, 11, 27, 19, 33); // 27 Des 2026 pukul 19.33 lokal

test('tenggat hari ini = 0 dan label hari ini', () => {
  const due = new Date(2026, 11, 27, 23, 59);
  assert.equal(daysRemaining(due, now), 0);
  assert.equal(loanDueLabel(due, now), 'Kembali hari ini');
});

test('tenggat besok = 1 hari lagi', () => {
  const due = new Date(2026, 11, 28, 0, 1);
  assert.equal(daysRemaining(due, now), 1);
  assert.equal(loanDueLabel(due, now), '1 hari lagi');
});

test('masa pinjam 14 hari = 14 hari lagi, bukan 15', () => {
  // Tenggat persis 14 x 24 jam dari sekarang (pola createLoan).
  const due = new Date(now.getTime() + 14 * 86400000);
  assert.equal(daysRemaining(due, now), 14);
  assert.equal(daysUntil(due, now), 14);
  assert.equal(loanDueLabel(due, now), '14 hari lagi');
});

test('tenggat kemarin = terlambat 1 hari', () => {
  const due = new Date(2026, 11, 26, 23, 59);
  assert.equal(daysRemaining(due, now), -1);
  assert.equal(loanDueLabel(due, now), 'Terlambat 1 hari');
});

test('jam berbeda pada tanggal yang sama tetap 0', () => {
  const pagi = new Date(2026, 11, 27, 1, 0);
  const malam = new Date(2026, 11, 27, 23, 0);
  assert.equal(daysRemaining(pagi, malam), 0);
  assert.equal(daysRemaining(malam, pagi), 0);
  assert.equal(loanDueLabel(pagi, malam), 'Kembali hari ini');
});
