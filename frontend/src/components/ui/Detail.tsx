import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Avatar } from './Avatar';

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="mb-4 inline-flex items-center gap-1.5 rounded text-sm font-medium text-brand-700 hover:underline"
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
      {label}
    </Link>
  );
}

interface HeroStat {
  label: string;
  value: ReactNode;
}

interface DetailHeroProps {
  name: string;
  eyebrow?: ReactNode;
  position?: string | null;
  department?: string | null;
  badge: ReactNode;
  stats: HeroStat[];
}

export function DetailHero({ name, eyebrow, position, department, badge, stats }: DetailHeroProps) {
  const [firstName = '', ...rest] = name.split(' ');
  return (
    <section className="mb-6 overflow-hidden rounded-surface border border-ink-200/80 bg-white shadow-card">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar
            firstName={firstName}
            lastName={rest[rest.length - 1]}
            size="lg"
            className="size-16"
          />
          <div className="min-w-0">
            {eyebrow && <p className="text-sm text-ink-600">{eyebrow}</p>}
            <h1 className="truncate text-2xl font-bold tracking-tight text-ink-900">{name}</h1>
            <p className="truncate text-base text-ink-600">
              {[position, department].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">{badge}</div>
      </div>
      {stats.length > 0 && (
        <dl
          className={cn(
            'grid grid-cols-2 gap-px border-t border-ink-100 bg-ink-100',
            stats.length >= 4
              ? 'sm:grid-cols-4'
              : stats.length === 3
                ? 'sm:grid-cols-3'
                : 'sm:grid-cols-2',
          )}
        >
          {stats.map((stat) => (
            <div key={stat.label} className="bg-white px-5 py-4">
              <dt className="text-sm text-ink-600">{stat.label}</dt>
              <dd className="tabular mt-1 text-xl font-semibold text-ink-900">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function DetailGrid({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-6">{main}</div>
      <aside className="flex min-w-0 flex-col gap-6">{side}</aside>
    </div>
  );
}

export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-end gap-2 max-md:sticky max-md:bottom-3 max-md:z-20 max-md:rounded-surface max-md:border max-md:border-ink-200 max-md:bg-white max-md:p-3 max-md:shadow-md">
      {children}
    </div>
  );
}
