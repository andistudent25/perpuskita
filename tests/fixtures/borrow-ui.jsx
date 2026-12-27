export const formatRupiah = value => 'Rp' + Number(value || 0).toLocaleString('id-ID');
export const loanFine = () => new URLSearchParams(location.search).has('payment') ? 1000 : 0;
export const bookPrice = () => 0;
export function useBorrow() {
  const payment = new URLSearchParams(location.search).has('payment');
  const book = { id: 'fixture', title: 'Buku Contoh', authors: ['Penulis Contoh'], price: 10000 };
  return { loans: payment ? [{ id: 'fixture-loan', books: [book], nama: 'Anggota Contoh', nim: 'Contoh', tanggalKembali: '2020-01-01' }] : [],
    cart: payment ? [book] : [], items: [], isBorrowed: () => false, inCart: () => false,
    clearCart() {}, removeFromCart() {}, addBook() {}, removeBook() {}, clearBooks() {},
    addLoan() {}, returnLoan() {}, payFine() {}, addToCart() {} };
}
