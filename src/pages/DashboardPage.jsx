// ============================================================
// pages/DashboardPage.jsx — dashboard setelah login.
// User: Daftar Pinjam + Usulan Buku.
// Admin: hanya Daftar Pinjam Buku (tanpa Usulan Buku).
// ============================================================
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import BorrowPage from './BorrowPage.jsx';
import ProposalPage from './ProposalPage.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import UserDashboard from './UserDashboard.jsx';

export default function DashboardPage({ onNavigate, onToast, theme, onToggleTheme }) {
  const { user, isAdmin, logout } = useAuth();
  const [tab, setTab] = useState('borrow');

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

  return (
    <main className="page-enter">
      <div className="container dashboard-head">
        <div>
          <h1>{isAdmin ? 'Dashboard Admin 🛡️' : 'Dashboard Saya 👋'}</h1>
          <p>
            {user.name} · {user.email} · {isAdmin ? 'Admin' : 'Anggota'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            logout();
            onToast('Sudah keluar. Sampai jumpa 👋');
            onNavigate('home');
          }}
        >
          Keluar
        </button>
      </div>
      <div className="container dashboard-tabs">
        <button
          type="button"
          className={tab === 'borrow' ? 'auth-tab-active' : ''}
          onClick={() => setTab('borrow')}
        >
          {isAdmin ? 'Daftar Pinjam Buku' : 'Daftar Pinjam'}
        </button>
        {!isAdmin && (
          <button
            type="button"
            className={tab === 'proposal' ? 'auth-tab-active' : ''}
            onClick={() => setTab('proposal')}
          >
            💡 Usulan Buku
          </button>
        )}
      </div>
      {tab === 'borrow' && <BorrowPage onNavigate={onNavigate} onToast={onToast} />}
      {tab === 'proposal' && !isAdmin && <ProposalPage onToast={onToast} />}
    </main>
  );
}
