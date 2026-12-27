export async function fetchBooksBySubject(subject) {
  return subject === 'programming'
    ? [{ id: 'mock-catalog', title: 'Katalog Contoh', authors: ['Penulis Contoh'], category: 'Pemrograman' }]
    : [];
}
