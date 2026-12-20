import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <>
      <header className="header">
        <span>HRMS</span>
        {user && (
          <div className="header-user">
            <span>{`logged in as ${user.firstName} (${user.role})`}</span>
            <button type="button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        )}
      </header>
      {/* Placeholder: each feature page adds its own link here. */}
      <nav className="nav" aria-label="Main navigation">
        <Link to="/">Home</Link>
        {user?.role === 'HR Admin' && <Link to="/employees/new">Add employee</Link>}
      </nav>
      <main className="main">{children}</main>
    </>
  );
}
