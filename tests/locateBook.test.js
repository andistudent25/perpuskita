import test from 'node:test';
import assert from 'node:assert/strict';
import { bookMatchesLocate, findLocateBook } from '../src/services/locateBook.js';

const knuth = {
  title: 'The Art of Computer Programming',
  authors: ['Donald E. Knuth'],
};

test('cari rak cocok nama penulis, bukan judul persis saja', () => {
  assert.equal(bookMatchesLocate(knuth, 'Knuth'), true);
  assert.equal(bookMatchesLocate(knuth, 'donald knuth'), true);
  assert.equal(bookMatchesLocate(knuth, 'computer'), true);
  assert.equal(bookMatchesLocate(knuth, 'art programming'), true);
  assert.equal(bookMatchesLocate(knuth, 'Knuth sejarah'), false);
  assert.equal(bookMatchesLocate(knuth, ''), false);
});

test('cari rak abaikan aksen dan tanda baca', () => {
  const book = { title: 'Café Society!', author: 'José Rizal' };
  assert.equal(bookMatchesLocate(book, 'cafe'), true);
  assert.equal(bookMatchesLocate(book, 'jose rizal'), true);
  assert.equal(findLocateBook([knuth, book], 'Knuth'), knuth);
  assert.equal(findLocateBook([knuth], 'tidak ada'), null);
});

test('judul persis menang skor atas parsial', () => {
  const exact = { title: 'Dasar Pemrograman Java', authors: ['Tim'] };
  const partial = { title: 'Dasar Pemrograman Java Lanjutan', authors: ['Tim'] };
  assert.equal(findLocateBook([partial, exact], 'Dasar Pemrograman Java'), exact);
  assert.equal(findLocateBook([partial, exact], 'pemrograman java'), partial);
});
