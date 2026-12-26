export function decodeBookId(encoded) {
  try { return decodeURIComponent(encoded || ''); } catch { return ''; }
}

export function scienceScore(book) {
  const subjects = (book.rankingSubjects || book.subjects || []).map(subject => String(subject).trim().toLowerCase().replace(/\s+/g, ' '));
  const literary = subjects.some(subject => /\b(fiction|novels?|literature|drama)\b/.test(subject));
  const scientific = subjects.some(subject =>
    !/\b(fiction|novels?|literature|drama)\b/.test(subject) &&
    /\b(science|physics|chemistry|biology|astronomy|mathematics)\b/.test(subject)
  );
  return scientific && !literary ? 1 : literary ? -1 : 0;
}
