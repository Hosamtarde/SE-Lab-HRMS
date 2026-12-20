import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { Network } from './Network';

export const FOOTER_TEXT =
  'BestHR - Palestine Polytechnic University, Software Engineering Laboratory';

// Frame of the login page: a centred card over the light network line art.
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-brand-50">
      <Network />
      <header className="relative flex items-center justify-between gap-3 px-5 py-4 sm:px-10 sm:py-6">
        <Logo />
      </header>
      <main id="main" className="relative flex flex-1 items-center justify-center px-5 py-6 sm:px-10">
        <div className="w-full max-w-[28rem]">
          <div className="rounded-dialog border border-ink-200 bg-white p-6 shadow-md sm:p-8">{children}</div>
        </div>
      </main>
      <p className="relative px-5 pb-5 text-center text-sm text-ink-600">{FOOTER_TEXT}</p>
    </div>
  );
}
