import test from "node:test";
import assert from "node:assert/strict";
import { mapDbBook, mapLoan, mapOrder, proposalReasonWithYear, ratingSummary, loanFineAmount, isBlockedStatus } from "../src/services/db.js";

test("mapDbBook: status menunggu dan harga ajuan dipertahankan", () => {
  const book = mapDbBook({ id: 7, title: "Karya", author: "Andi, Budi", price: 0, proposed_price: 10000, status: "menunggu", owner: "u1" });
  assert.equal(book.id, "db-7");
  assert.deepEqual(book.authors, ["Andi", "Budi"]);
  assert.equal(book.proposedPrice, 10000);
  assert.equal(book.free, true);
});

test("mapLoan + denda: menunggu verifikasi belum lunas", () => {
  const loan = mapLoan({ id: 3, name: "Uji", books: [{ title: "X" }], due_at: new Date(Date.now() - 3 * 86400000).toISOString(), returned: false, fine_paid: false, fine_status: "menunggu_verifikasi" });
  assert.equal(loan.fineStatus, "menunggu_verifikasi");
  assert.ok(loanFineAmount(loan, 1000) >= 3000);
  const lunas = { ...loan, dendaDibayar: true, fineStatus: "lunas" };
  assert.equal(loanFineAmount(lunas, 1000), 0);
});

test("mapOrder: buyer UUID, nama pembeli dari note", () => {
  const order = mapOrder({ id: 9, buyer: "uuid-1", user_id: null, note: "Andi", email: "a@b.id", books: [{ title: "A", price: 50000 }], total: 50000, status: "menunggu" });
  assert.equal(order.total, 50000);
  assert.equal(order.status, "menunggu");
  assert.equal(order.buyer, "uuid-1");
  assert.equal(order.userId, "uuid-1"); // fallback row.buyer bila user_id kosong
  assert.equal(order.buyerName, "Andi");
});

test("proposalReasonWithYear: tahun digabung ke reason, tanpa kolom year", () => {
  assert.equal(proposalReasonWithYear("Untuk tugas", 2024), "Untuk tugas (Tahun terbit: 2024)");
  assert.equal(proposalReasonWithYear("", 2024), "(Tahun terbit: 2024)");
  assert.equal(proposalReasonWithYear("Untuk tugas", null), "Untuk tugas");
  assert.equal(proposalReasonWithYear("X (Tahun terbit: 2024)", 2024), "X (Tahun terbit: 2024)");
});

test("rating hanya dari ulasan asli", () => {
  assert.deepEqual(ratingSummary([]), { rating: null, count: 0 });
  assert.equal(ratingSummary([{ stars: 4 }, { stars: 2 }]).rating, 3);
});

test("status blokir legacy dan baru dikenali", () => {
  assert.equal(isBlockedStatus("diblokir"), true);
  assert.equal(isBlockedStatus("blocked"), true);
  assert.equal(isBlockedStatus("aktif"), false);
});
