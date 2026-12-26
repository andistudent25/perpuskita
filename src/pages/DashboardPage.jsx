// ============================================================
// pages/DashboardPage.jsx — dashboard setelah login.
// User dan admin diarahkan ke dashboard sesuai peran akun.
// ============================================================
import { useAuth } from '../context/AuthContext.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import UserDashboard from './UserDashboard.jsx';

export default function DashboardPage({ onNavigate, onToast, theme, onToggleTheme }) {
  const { user, isAdmin } = useAuth();

  if (!user) {
    return (
      <main className="container page-enter center">
        <h1>Silakan masuk dulu</h1>
        <p>Dashboard hanya untuk yang sudah punya akun.</p>
        <button type="button" className="btn btn-primary" onClick={() => onNavigate('login')}>
          Ke Halaman Masuk
        </button>
      </main>
    );
  }

  if (isAdmin) {
    return <AdminDashboard onNavigate={onNavigate} onToast={onToast} theme={theme} onToggleTheme={onToggleTheme} />;
  }

  return <UserDashboard onNavigate={onNavigate} onToast={onToast} theme={theme} onToggleTheme={onToggleTheme} />;
}
