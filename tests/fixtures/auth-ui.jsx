export function useAuth() {
  const isAdmin = new URLSearchParams(location.search).get('role') === 'admin';
  return {
    user: { id: 'fixture-user', name: isAdmin ? 'Admin Contoh' : 'Pengguna Uji', email: 'fixture@example.invalid' },
    isAdmin,
    logout() {}, updateProfile: async () => {}, changePassword: async () => {},
  };
}
