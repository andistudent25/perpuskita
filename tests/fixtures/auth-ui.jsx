export function useAuth() {
  return {
    user: { id: 'fixture-user', name: 'Pengguna Uji', email: 'fixture@example.invalid' },
    logout() {}, updateProfile: async () => {}, changePassword: async () => {},
  };
}
