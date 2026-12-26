import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidReviewRating } from '../src/utils/reviewRating.js';

test('ratings accept exactly the five integer choices', () => {
  for (const value of [1, 2, 3, 4, 5]) assert.equal(isValidReviewRating(value), true);
  for (const value of [0, 6, -1, 2.5, '3', null, undefined, NaN]) {
    assert.equal(isValidReviewRating(value), false);
  }
});
