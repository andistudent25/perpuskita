// ============================================================
// pages/DashboardPage.jsx — dashboard setelah login.
// User dan admin diarahkan ke dashboard sesuai peran akun.
// Tema permanen gelap: tidak ada prop theme/onToggleTheme.
// ============================================================
import { useAuth } from '../context/AuthContext.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import UserDashboard from './UserDashboard.jsx';

export default function DashboardPage({ onNavigate, onToast, onOpenBook }) {
  const { user, isAdmin, loading } = useAuth();

  if (loading) {
    return (
      <main className="container page-enter center" aria-live="polite">
        <p>Memuat sesi…</p>
      </main>
    );
  }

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
    return <AdminDashboard onNavigate={onNavigate} onToast={onToast} />;
  }

  return <UserDashboard onNavigate={onNavigate} onToast={onToast} onOpenBook={onOpenBook} />;
}
