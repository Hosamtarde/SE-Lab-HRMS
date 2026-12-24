import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { navItemsFor } from '../app/nav';
import { useAuth } from '../auth/useAuth';
import { useUnreadNotifications } from '../hooks/useUnreadNotifications';
import { cn } from '../lib/cn';
import { Logo } from './auth/Logo';
import { AccountMenu } from './layout/AccountMenu';
import { NavLinks } from './layout/NavLinks';
import { NotificationBell } from './layout/NotificationBell';
import { tileClass } from './layout/tile';

const MOBILE_NAV_ID = 'mobile-navigation';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const items = user ? navItemsFor(user.role) : [];
  const unread = useUnreadNotifications(Boolean(user));

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        document.getElementById(`${MOBILE_NAV_ID}-toggle`)?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  function handleSignOut() {
    logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-brand-700 px-3 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      <header
        className={cn(
          'sticky top-0 z-30 border-b bg-white/70 backdrop-blur-xl backdrop-saturate-150 transition-shadow duration-200',
          scrolled || menuOpen
            ? 'border-ink-200 shadow-[0_8px_24px_-12px_rgb(4_47_46/0.25)]'
            : 'border-ink-200/60',
        )}
      >
        <div className="mx-auto flex h-[60px] w-full max-w-[1440px] items-center gap-3 px-4 sm:px-8 min-[1920px]:max-w-[1600px]">
          {user && (
            <button
              id={`${MOBILE_NAV_ID}-toggle`}
              type="button"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls={MOBILE_NAV_ID}
              onClick={() => setMenuOpen((open) => !open)}
              className={cn(tileClass, 'lg:hidden')}
            >
              {menuOpen ? (
                <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          )}

          <Logo />

          <nav aria-label="Main navigation" className="ml-4 hidden min-w-0 flex-1 lg:flex">
            <NavLinks items={items} />
          </nav>

          {user && (
            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              <NotificationBell unread={unread} />
              <AccountMenu user={user} onSignOut={handleSignOut} />
            </div>
          )}
        </div>

        {user && menuOpen && (
          <nav
            id={MOBILE_NAV_ID}
            aria-label="Mobile navigation"
            className="animate-scale-in border-t border-ink-200/60 px-4 py-3 sm:px-8 lg:hidden"
          >
            <NavLinks items={items} vertical onNavigate={() => setMenuOpen(false)} />
          </nav>
        )}
      </header>

      <main
        id="main"
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-8 lg:py-10 min-[1920px]:max-w-[1600px]"
      >
        <Outlet />
      </main>
    </div>
  );
}
