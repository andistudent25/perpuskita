export async function fetchBooksBySubject(subject) {
  const mode = sessionStorage.getItem('stats-fixture-mode');
  if (mode === 'fail' || (mode === 'partial' && subject === 'science')) throw new Error('Simulasi gagal');
  if (mode === 'empty') return [];
  return [{ title: 'Buku Uji', authors: ['Penulis Uji'], year: 2000, coverId: 1 }];
}
