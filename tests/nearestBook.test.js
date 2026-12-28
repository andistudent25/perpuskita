import test from "node:test";
import assert from "node:assert/strict";
import { findNearestBook } from "../src/services/nearestBook.js";

const book = (id, x, y, z) => ({ id, position: { x, y, z } });

test("buku terdekat menang, bukan yang pertama di daftar", () => {
  const books = [book("jauh", 0, 1.6, -4), book("dekat", 0, 1.6, -1.2), book("sedang", 2, 1.6, -2)];
  const found = findNearestBook({ origin: { x: 0, y: 1.6, z: 0 }, books, radius: 4.5 });
  assert.equal(found?.id, "dekat");
});

test("di luar radius hasilnya null", () => {
  const books = [book("jauh", 0, 1.6, -4.6), book("jauh2", 5, 1.6, 0)];
  assert.equal(findNearestBook({ origin: [0, 1.6, 0], books, radius: 4.5 }), null);
});

test("tepat di batas radius tetap terpilih", () => {
  const books = [book("batas", 0, 0, -4.5)];
  assert.equal(findNearestBook({ origin: [0, 0, 0], books, radius: 4.5 })?.id, "batas");
});

test("dot longgar tetap terpilih: buku di samping / sedikit di belakang kamera", () => {
  // Kamera menghadap -Z. Buku di samping (dot 0) dan sedikit di
  // belakang (dot negatif kecil) dulu ditolak syarat dot >= 0.8.
  const samping = [book("samping", 2, 1.6, 0)];
  assert.equal(
    findNearestBook({ origin: [0, 1.6, 0], direction: [0, 0, -1], books: samping, radius: 4.5 })?.id,
    "samping",
  );
  const belakang = [book("belakang", 2, 1.6, 0.5)];
  assert.equal(
    findNearestBook({
      origin: [0, 1.6, 0], direction: [0, 0, -1], books: belakang, radius: 4.5, minDot: -0.35,
    })?.id,
    "belakang",
  );
});

test("daftar kosong / tidak valid hasilnya null", () => {
  assert.equal(findNearestBook({ origin: [0, 0, 0], books: [], radius: 4.5 }), null);
  assert.equal(findNearestBook({ origin: [0, 0, 0], radius: 4.5 }), null);
  assert.equal(
    findNearestBook({ origin: [0, 0, 0], books: [{ id: "rusak", position: null }], radius: 4.5 }),
    null,
  );
});

test("origin titik kena rak memilih buku terdekat dari titik itu", () => {
  const books = [book("kiri", -3, 2, -5), book("kanan", 0.4, 2, -5.1)];
  const found = findNearestBook({ origin: { x: 0, y: 2, z: -5 }, books, radius: 3.5 });
  assert.equal(found?.id, "kanan");
});
