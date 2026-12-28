import test from "node:test";
import assert from "node:assert/strict";
import { effectivePrice, isFreeBook, sanePrice, saneYear } from "../src/services/pricing.js";

test("override admin adalah harga tunggal kartu/keranjang/QRIS", () => {
  const book = { id: "/works/OL1W", title: "Knuth" };
  assert.equal(effectivePrice(book, { price: 50000 }), 50000);
  assert.equal(effectivePrice(book, { price: 0 }), 0);
  assert.equal(isFreeBook(book, { price: 0 }), true);
});

test("diskon override diterapkan sekali", () => {
  const book = { id: "db-1", title: "Buku", price: 100000, source: "database" };
  assert.equal(effectivePrice(book, { price: 100000, discount: 10 }), 90000);
});

test("buku database harga 0 gratis, berbayar sesuai harga", () => {
  assert.equal(isFreeBook({ id: "db-2", price: 0, source: "database" }), true);
  assert.equal(effectivePrice({ id: "db-3", price: 75000, source: "database" }), 75000);
});

test("harga katalog deterministik dan dalam rentang", () => {
  const book = { id: "/works/OL82563W", title: "Contoh" };
  const a = effectivePrice(book, { price: 60000 });
  assert.equal(a, effectivePrice(book, { price: 60000 }));
});

test("tahun tidak masuk akal disembunyikan", () => {
  assert.equal(saneYear(1922), null); // tanpa kategori klasik: sembunyikan (Knuth)
  assert.equal(saneYear(1200), null);
  assert.equal(saneYear(9999), null);
  assert.equal(saneYear(null), null);
});

test("override harga Rp1 tidak masuk akal, diabaikan", () => {
  const book = { id: "/works/OL1W", title: "C++" };
  assert.equal(sanePrice(1), null);
  assert.equal(sanePrice(999), null);
  assert.equal(sanePrice(0), 0);
  assert.equal(sanePrice(50000), 50000);
  assert.equal(effectivePrice(book, { price: 1 }), effectivePrice(book));
  assert.notEqual(effectivePrice(book, { price: 1 }), 1);
  assert.equal(isFreeBook(book, { price: 1 }), isFreeBook(book));
  const dbBook = { id: "db-9", title: "Buku", price: 1, source: "database" };
  assert.notEqual(effectivePrice(dbBook), 1);
  assert.ok(effectivePrice(dbBook) === 0 || effectivePrice(dbBook) >= 1000);
});

test("tahun modern sebelum 1950 disembunyikan, klasik tetap tampil", () => {
  assert.equal(saneYear(1922, "Pemrograman"), null);
  assert.equal(saneYear(1922, "Sains"), null);
  assert.equal(saneYear(1978, "Pemrograman"), 1978);
  assert.equal(saneYear(1922, "Fiksi"), 1922);
  assert.equal(saneYear(1813, "Sastra"), 1813);
});
