import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBookId, scienceScore } from '../src/utils/catalog.js';

test('book IDs round-trip through URL encoding', () => {
  for (const id of ['/works/OL123W', 'local:book/é #1']) {
    assert.equal(decodeBookId(encodeURIComponent(id)), id);
  }
  assert.equal(decodeBookId('%invalid'), '');
  assert.equal(decodeBookId(''), '');
});

test('science ranking uses subject metadata and retains unknowns', () => {
  assert.equal(scienceScore({ subjects: ['Physics'] }), 1);
  assert.equal(scienceScore({ subjects: ['Drama'] }), -1);
  assert.equal(scienceScore({}), 0);
});

test('science ranking distinguishes science fiction from scientific disciplines', () => {
  const books = [
    { title: 'Romeo and Juliet', subjects: ['Drama', 'Literature'] },
    { title: 'Brave New World', subjects: ['Science fiction', 'Science'] },
    { title: 'Unknown' },
    { title: 'Biology textbook', rankingSubjects: ['Education', '  BIOLOGY  '] },
    { title: 'Physics textbook', subjects: ['Physics'] },
  ];
  const ranked = [...books].sort((a, b) => scienceScore(b) - scienceScore(a));
  assert.deepEqual(ranked.map(b => b.title), [
    'Biology textbook', 'Physics textbook', 'Unknown', 'Romeo and Juliet', 'Brave New World',
  ]);
  assert.equal(scienceScore({ subjects: ['Science fiction'] }), -1);
});
