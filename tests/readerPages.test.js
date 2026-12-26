import test from 'node:test';
import assert from 'node:assert/strict';
import { splitIntoPages } from '../src/utils/readerPages.js';

test('short and multiline text is normalized without markup', () => {
  assert.deepEqual(splitIntoPages('<p>Halo</p>\n dunia'), ['Halo dunia']);
  assert.deepEqual(splitIntoPages(''), []);
});
test('long descriptions retain the final words beyond ten pages', () => {
  const text = Array.from({ length: 900 }, (_, i) => 'kata' + i).join(' ');
  const pages = splitIntoPages(text);
  assert.ok(pages.length > 10);
  assert.ok(pages.every(page => page.length <= 260));
  assert.equal(pages.join(' '), text);
});
test('a long unbroken word is preserved', () => {
  const word = 'x'.repeat(400);
  assert.deepEqual(splitIntoPages(word), [word]);
});
