export const coverUrl = () => '';
export async function postForm() {
  await new Promise(resolve => setTimeout(resolve, 150));
  if (sessionStorage.getItem('payment-fixture-mode') === 'error') throw new Error('Simulasi gagal');
  return { id: 'contoh' };
}
