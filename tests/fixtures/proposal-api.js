export async function postForm() {
  await new Promise(resolve => setTimeout(resolve, 500));
  if (sessionStorage.getItem('proposal-fixture-mode') === 'fail') throw new Error('Simulasi gagal jaringan');
  return { id: 42 };
}
