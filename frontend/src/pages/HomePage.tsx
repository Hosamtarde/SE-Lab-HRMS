import { useCallback, useEffect, useState } from 'react';
import { getDashboard, type Dashboard } from '../api/dashboard';
import {
  OwnAttendanceCard,
  OwnRequestsCard,
  PendingRequestsCard,
  ScopeAttendanceCard,
} from '../components/dashboard/DashboardCards';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { ErrorState, Panel } from '../components/ui';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

// An answer without one of the three known scopes is shown as an error, never rendered.
const isDashboard = (value: unknown): value is Dashboard =>
  typeof value === 'object' &&
  value !== null &&
  ['self', 'team', 'company'].includes((value as { scope?: unknown }).scope as string);

function DashboardCards({ dashboard }: { dashboard: Dashboard }) {
  if (dashboard.scope === 'self') {
    return (
      <>
        <OwnAttendanceCard attendance={dashboard.attendance} />
        <OwnRequestsCard requests={dashboard.requests} />
      </>
    );
  }
  return (
    <>
      <ScopeAttendanceCard scope={dashboard.scope} attendance={dashboard.attendance} />
      <PendingRequestsCard scope={dashboard.scope} pending={dashboard.requests.pending} />
    </>
  );
}

// The page users land on after login. The server decides the scope by role
// (BR-13): the Employee sees the own data, the Manager the team and the HR
// Admin the whole company.
export function HomePage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(
    () =>
      getDashboard()
        .then((result) => {
          if (!isDashboard(result)) {
            throw new Error('The server sent an unexpected answer');
          }
          setDashboard(result);
        })
        .catch((caught: unknown) => {
          setDashboard(null);
          setError(errorText(caught));
        })
        .finally(() => setLoading(false)),
    [],
  );

  // A retry shows the loading state again; the first load starts in it.
  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    return fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  let content;
  if (loading) {
    content = <Loading />;
  } else if (error || !dashboard) {
    content = (
      <Panel>
        <ErrorState
          title="Could not load the dashboard"
          description={error}
          onRetry={() => void load()}
        />
      </Panel>
    );
  } else {
    content = (
      <div className="grid gap-6 lg:grid-cols-2">
        <DashboardCards dashboard={dashboard} />
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" />
      {content}
    </>
  );
}
