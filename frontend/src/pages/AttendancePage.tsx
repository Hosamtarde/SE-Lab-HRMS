import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogIn, LogOut } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { AttendanceRecord, AttendanceToday } from '../api/attendance';
import { hasRequiredRole } from '../auth/roleHierarchy';
import { useAuth } from '../auth/useAuth';
import { TeamAttendancePanel } from '../components/attendance/TeamAttendancePanel';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import {
  Badge,
  Button,
  ErrorState,
  Notice,
  Panel,
  SkeletonRows,
  WorkdayRibbon,
  type BadgeTone,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { formatWorkingHours, longDate, shortTime } from '../lib/format';

type Action = 'check-in' | 'check-out';

function stateOf({ checkInTime, checkOutTime }: AttendanceToday): {
  label: string;
  tone: BadgeTone;
} {
  if (checkOutTime) {
    return {
      label: `Checked out at ${shortTime(checkOutTime)}`,
      tone: 'brand',
    };
  }
  if (checkInTime) {
    return {
      label: `Checked in at ${shortTime(checkInTime)}`,
      tone: 'success',
    };
  }
  return { label: 'Not checked in', tone: 'neutral' };
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function AttendancePage() {
  const { user } = useAuth();
  const { hash } = useLocation();
  const today = useApi<AttendanceToday>('/attendance/today');
  const seesTeam = user ? hasRequiredRole(user.role, 'Manager') : false;
  const ready = Boolean(today.data);

  useEffect(() => {
    if (ready && hash === '#team-attendance') {
      document.getElementById('team-attendance')?.scrollIntoView?.({ block: 'start' });
    }
  }, [ready, hash]);

  let content;
  if (today.loading) {
    content = (
      <Panel flush>
        <SkeletonRows rows={2} />
      </Panel>
    );
  } else if (today.error || !today.data) {
    content = (
      <Panel>
        <ErrorState
          title="Could not load today's attendance"
          description={today.error}
          onRetry={today.reload}
        />
      </Panel>
    );
  } else {
    content = <TodayCard initial={today.data} />;
  }

  return (
    <>
      <PageHeader title="Attendance" />
      {content}
      {seesTeam && today.data && (
        <div className="mt-6">
          <TeamAttendancePanel
            today={today.data.attendanceDate}
            everyone={user?.role === 'HR Admin'}
          />
        </div>
      )}
    </>
  );
}

function TodayCard({ initial }: { initial: AttendanceToday }) {
  const [now] = useState(() => new Date());
  const [today, setToday] = useState(initial);
  const [saving, setSaving] = useState<Action | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const state = stateOf(today);
  const action: Action | null = today.checkOutTime
    ? null
    : today.checkInTime
      ? 'check-out'
      : 'check-in';

  async function record(next: Action) {
    setSaving(next);
    setServerError(null);
    setSuccess(null);
    let latest: AttendanceToday | null = null;
    try {
      const result = await apiRequest<AttendanceRecord>(`/attendance/${next}`, {
        method: 'POST',
      });
      latest = result;
      setSuccess(
        next === 'check-in'
          ? `Checked in at ${shortTime(result.checkInTime ?? '')}.`
          : `Checked out at ${shortTime(result.checkOutTime ?? '')}.`,
      );
    } catch (error) {
      setServerError(errorText(error));
    }
    latest = (await apiRequest<AttendanceToday>('/attendance/today').catch(() => null)) ?? latest;
    if (latest) {
      setToday(latest);
    }
    setSaving(null);
  }

  const button =
    action === 'check-in' ? (
      <Button icon={LogIn} loading={saving === 'check-in'} onClick={() => record('check-in')}>
        {saving === 'check-in' ? 'Checking in...' : 'Check in'}
      </Button>
    ) : action === 'check-out' ? (
      <Button
        variant="secondary"
        icon={LogOut}
        loading={saving === 'check-out'}
        onClick={() => record('check-out')}
      >
        {saving === 'check-out' ? 'Checking out...' : 'Check out'}
      </Button>
    ) : undefined;

  return (
    <div className="flex flex-col gap-6">
      {serverError && <ErrorMessage message={serverError} />}
      {success && <Notice message={success} />}

      <Panel title="Today" description={longDate(today.attendanceDate)} actions={button}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-sm text-ink-600">Current state</span>
            <Badge tone={state.tone} dot>
              {state.label}
            </Badge>
          </div>
          {today.checkInTime && (
            <WorkdayRibbon checkIn={today.checkInTime} checkOut={today.checkOutTime} now={now} />
          )}
          <div className="flex flex-col gap-1 text-sm text-ink-600">
            {today.checkOutTime && today.checkInTime && (
              <span>Checked in at {shortTime(today.checkInTime)}</span>
            )}
            {today.checkOutTime && today.workingHours !== null && (
              <span>
                Hours worked today:{' '}
                <strong className="font-semibold text-ink-900">
                  {formatWorkingHours(today.workingHours)}
                </strong>
              </span>
            )}
            {!today.checkInTime && <span>No check-in recorded today.</span>}
            {action === null && <span>You have checked out for today.</span>}
          </div>
        </div>
      </Panel>
    </div>
  );
}
