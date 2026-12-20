import { FileQuestion } from 'lucide-react';
import { ButtonLink, EmptyState, Panel } from '../components/ui';

export function NotFoundPage() {
  return (
    <Panel className="mx-auto max-w-2xl">
      <p className="text-center text-sm font-semibold text-ink-600">Error 404</p>
      <EmptyState
        className="pt-4"
        icon={FileQuestion}
        title="Page not found"
        description="The page you are looking for does not exist."
        action={
          <ButtonLink to="/" variant="secondary">
            Back to dashboard
          </ButtonLink>
        }
      />
    </Panel>
  );
}
