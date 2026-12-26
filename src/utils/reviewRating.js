export function isValidReviewRating(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}
