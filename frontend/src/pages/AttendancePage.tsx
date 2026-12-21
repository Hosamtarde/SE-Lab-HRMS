import { useState } from 'react';
import { CircleCheck, LogIn, LogOut } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { AttendanceRecord, AttendanceToday } from '../api/attendance';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { Badge, Button, ErrorState, Panel, type BadgeTone } from '../components/ui';
import { useApi } from '../hooks/useApi';

type Action = 'check-in' | 'check-out';

// HH:MM:SS from the server, shown as HH:MM.
const shortTime = (time: string) => time.slice(0, 5);

// Decimal hours from the server shown as "7 h 32 min", or "45 min" under one hour.
function formatWorkingHours(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return wholeHours === 0 ? `${minutes} min` : `${wholeHours} h ${minutes} min`;
}

// YYYY-MM-DD read as a local day, so the date never moves with the timezone.
function longDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function stateOf({ checkInTime, checkOutTime }: AttendanceToday): {
  label: string;
  tone: BadgeTone;
} {
  if (checkOutTime) {
    return { label: `Checked out at ${shortTime(checkOutTime)}`, tone: 'brand' };
  }
  if (checkInTime) {
    return { label: `Checked in at ${shortTime(checkInTime)}`, tone: 'success' };
  }
  return { label: 'Not checked in', tone: 'neutral' };
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function AttendancePage() {
  const today = useApi<AttendanceToday>('/attendance/today');

  let content;
  if (today.loading) {
    content = <Loading />;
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
    </>
  );
}

function TodayCard({ initial }: { initial: AttendanceToday }) {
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
    // Refreshes the card after every action, also after an error.
    try {
      latest = await apiRequest<AttendanceToday>('/attendance/today');
    } catch {
      // Keeps the answer of the action, or the card as it was.
    }
    if (latest) {
      setToday(latest);
    }
    setSaving(null);
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      {serverError && <ErrorMessage message={serverError} />}
      {success && (
        <div
          className="flex items-start gap-2.5 rounded-control border border-success-border bg-success-bg px-4 py-3 text-sm text-success"
          role="status"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <Panel title="Today" description={longDate(today.attendanceDate)}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col items-start gap-2">
            <span className="text-sm text-ink-600">Current state</span>
            <Badge tone={state.tone}>{state.label}</Badge>
            {today.checkOutTime && today.checkInTime && (
              <span className="text-sm text-ink-600">
                Checked in at {shortTime(today.checkInTime)}
              </span>
            )}
            {today.checkOutTime && today.workingHours !== null && (
              <span className="text-sm text-ink-600">
                Hours worked today:{' '}
                <strong className="font-semibold text-ink-900">
                  {formatWorkingHours(today.workingHours)}
                </strong>
              </span>
            )}
            {!today.checkInTime && (
              <span className="text-sm text-ink-600">No check-in recorded today.</span>
            )}
          </div>

          {action === 'check-in' && (
            <Button
              icon={LogIn}
              loading={saving === 'check-in'}
              onClick={() => record('check-in')}
              className="w-full sm:w-auto"
            >
              {saving === 'check-in' ? 'Checking in...' : 'Check in'}
            </Button>
          )}
          {action === 'check-out' && (
            <Button
              icon={LogOut}
              loading={saving === 'check-out'}
              onClick={() => record('check-out')}
              className="w-full sm:w-auto"
            >
              {saving === 'check-out' ? 'Checking out...' : 'Check out'}
            </Button>
          )}
          {action === null && (
            <p className="text-sm text-ink-600">You have checked out for today.</p>
          )}
        </div>
      </Panel>
    </div>
  );
}
