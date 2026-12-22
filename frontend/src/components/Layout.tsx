import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { navItemsFor } from '../app/nav';
import logoUrl from '../assets/logo.svg';
import { useAuth } from '../auth/AuthContext';
import { useUnreadNotifications } from '../hooks/useUnreadNotifications';
import { NavLinks } from './layout/NavLinks';
import { UserMenu } from './layout/UserMenu';

const MOBILE_NAV_ID = 'mobile-navigation';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const items = user ? navItemsFor(user.role) : [];
  const unreadNotifications = useUnreadNotifications(Boolean(user));
  const counts = { '/notifications': unreadNotifications };

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only rounded-control bg-brand-700 px-3 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-ink-200 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-4 sm:px-8">
          {user && (
            <button
              type="button"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls={MOBILE_NAV_ID}
              onClick={() => setMenuOpen((open) => !open)}
              className="grid size-10 shrink-0 place-items-center rounded-control text-ink-700 hover:bg-ink-50 md:hidden"
            >
              {menuOpen ? (
                <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          )}

          <Link to="/" className="shrink-0 rounded-control">
            <img src={logoUrl} alt="BestHR" width={128} height={36} className="h-9 w-auto" />
          </Link>

          <nav aria-label="Main navigation" className="hidden flex-1 justify-center md:flex">
            <NavLinks items={items} counts={counts} />
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {/* Slot for the notification bell. */}
            <div className="flex items-center" />
            {user && <UserMenu user={user} onLogout={handleLogout} />}
          </div>
        </div>

        {user && menuOpen && (
          <nav
            id={MOBILE_NAV_ID}
            aria-label="Mobile navigation"
            className="border-t border-ink-200 px-4 py-3 sm:px-8 md:hidden"
          >
            <NavLinks
              items={items}
              counts={counts}
              vertical
              onNavigate={() => setMenuOpen(false)}
            />
          </nav>
        )}
      </header>

      <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-8 lg:py-10">
        <Outlet />
      </main>
    </div>
  );
}
