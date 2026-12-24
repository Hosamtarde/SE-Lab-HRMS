import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn';
import { useCountUp } from '../../hooks/useCountUp';
import { Skeleton } from './States';

interface HeroBannerProps {
  title: string;
  eyebrow?: string;
  summary: ReactNode;
  actions?: ReactNode;
}

export function HeroBanner({ title, eyebrow, summary, actions }: HeroBannerProps) {
  return (
    <section className="rounded-surface bg-brand-800 px-6 py-6 text-white sm:px-8 sm:py-7">
      <div className="max-w-2xl">
        {eyebrow && <p className="text-sm font-medium text-white/80">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-2 max-w-xl text-md text-white/85">{summary}</p>
      </div>
      {actions && <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div>}
    </section>
  );
}

export const heroSolid =
  'border-transparent bg-white text-brand-900 shadow-md hover:bg-brand-50 active:bg-brand-100 focus-visible:outline-white';
export const heroOutline =
  'border border-white/40 bg-white/5 text-white shadow-none hover:border-white/60 hover:bg-white/15 active:bg-white/20 focus-visible:outline-white';

interface StatCardProps {
  label: string;
  value: number;
  suffix?: string;
  hint?: ReactNode;
  to?: string;
}

export function StatCard({ label, value, suffix = '', hint, to }: StatCardProps) {
  const shown = useCountUp(value);
  const body = (
    <>
      <span className="block text-sm font-medium text-ink-600">{label}</span>
      <span className="tabular mt-1 block text-4xl font-bold tracking-tight text-ink-900">
        <span aria-hidden="true">
          {Math.max(0, Math.round(shown)).toLocaleString('en-US')}
          {suffix && <span className="ml-0.5 text-xl font-semibold text-ink-500">{suffix}</span>}
        </span>
        <span className="sr-only">{`${value}${suffix}`}</span>
      </span>
      {hint && <span className="mt-2 block text-sm text-ink-600">{hint}</span>}
    </>
  );
  const classes = 'block rounded-surface border border-ink-200/80 bg-white p-5 shadow-card';
  return to ? (
    <Link
      to={to}
      className={cn(
        classes,
        'transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card-hover',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-surface border border-ink-200/80 bg-white p-5 shadow-card" aria-hidden="true">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-3 h-8 w-20" />
      <Skeleton className="mt-3 h-3.5 w-32" />
    </div>
  );
}
