import { ButtonLink, ErrorState, Panel } from '../components/ui';

export function ForbiddenPage() {
  return (
    <Panel className="mx-auto max-w-2xl">
      <p className="text-center text-sm font-semibold text-ink-600">Error 403</p>
      <ErrorState
        className="pt-4"
        title="Access denied"
        description="You do not have permission to view this page."
        action={
          <ButtonLink to="/" variant="secondary">
            Back to dashboard
          </ButtonLink>
        }
      />
    </Panel>
  );
}
