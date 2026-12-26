const subjects = {
  programming: ['Pemrograman Uji'], science: ['Sains Uji', 'Fiksi Uji'],
  history: ['Sejarah Uji'], fiction: ['Fiksi Uji'], business: ['Bisnis Uji'], art: ['Seni Uji'],
};
const books = subject => (subjects[subject] || ['Pencarian Uji']).map((title, i) => ({
  id: subject + i, title, authors: ['Penulis Uji'],
  subjects: title === 'Sains Uji' ? ['Physics'] : title === 'Fiksi Uji' ? ['Science fiction'] : [],
}));
export async function searchBooks(query) {
  await new Promise(resolve => setTimeout(resolve, query === 'subject:science' ? 1200 : 50));
  return books(query === 'subject:science' ? 'science' : query);
}
export async function fetchBooksBySubject(subject) {
  await new Promise(resolve => setTimeout(resolve, 50));
  return books(subject);
}
export const coverUrl = () => '';
