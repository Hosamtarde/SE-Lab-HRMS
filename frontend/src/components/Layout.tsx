import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="header">HRMS</header>
      {/* Placeholder: each feature page adds its own link here. */}
      <nav className="nav" aria-label="Main navigation">
        <Link to="/">Home</Link>
      </nav>
      <main className="main">{children}</main>
    </>
  );
}
