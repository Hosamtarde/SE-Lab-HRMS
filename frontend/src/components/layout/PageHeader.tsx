import type { ReactNode } from 'react';
import { SectionTabs, type SectionTab } from './SectionTabs';

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  tabs?: SectionTab[];
}

// The title row at the top of every page.
export function PageHeader({ title, description, actions, tabs }: PageHeaderProps) {
  return (
    <div className="mb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-base text-ink-600">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {tabs && <SectionTabs className="mt-5" label={title} tabs={tabs} />}
    </div>
  );
}
