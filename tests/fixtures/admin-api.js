export async function fetchBooksBySubject(subject) {
  return subject === 'programming'
    ? [{ id: 'mock-catalog', title: 'Katalog Contoh', authors: ['Penulis Contoh'], category: 'Pemrograman' }]
    : [];
}

export async function searchBooks() {
  return [{ id: 'mock-science', title: 'Sains Contoh', authors: ['Penulis Contoh'], category: 'Sains' }];
}
