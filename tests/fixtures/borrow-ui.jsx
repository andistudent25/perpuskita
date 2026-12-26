export const formatRupiah = value => 'Rp' + Number(value || 0).toLocaleString('id-ID');
export const loanFine = () => 0;
export const bookPrice = () => 0;
export function useBorrow() {
  return { loans: [], cart: [], items: [], isBorrowed: () => false, inCart: () => false };
}
