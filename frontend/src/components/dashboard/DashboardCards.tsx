import { ArrowRight } from 'lucide-react';
import type {
  AdminDashboard,
  EmployeeDashboard,
  ManagerDashboard,
} from '../../api/dashboard';
import { Badge, ButtonLink, Panel, type BadgeTone } from '../ui';

// HH:MM:SS from the server, shown as HH:MM.
const shortTime = (time: string) => time.slice(0, 5);

// Decimal hours shown as on the Attendance page: "7 h 32 min", or "45 min"
// under one hour.
function formatWorkingHours(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return wholeHours === 0 ? `${minutes} min` : `${wholeHours} h ${minutes} min`;
}

interface Stat {
  label: string;
  value: number;
}

// A row of labelled numbers; two columns on small screens when there are four.
function StatList({ stats }: { stats: Stat[] }) {
  return (
    <dl
      className={
        stats.length === 4 ? 'grid grid-cols-2 gap-3 sm:grid-cols-4' : 'grid grid-cols-3 gap-3'
      }
    >
      {stats.map(({ label, value }) => (
        <div
          key={label}
          className="min-w-0 rounded-control border border-ink-100 bg-ink-25 px-3 py-3"
        >
          <dt className="truncate text-sm text-ink-600">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold text-ink-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CardLink({ to, children }: { to: string; children: string }) {
  return (
    <div className="mt-5 flex">
      <ButtonLink to={to} variant="secondary" icon={ArrowRight} className="w-full sm:w-auto">
        {children}
      </ButtonLink>
    </div>
  );
}

function attendanceState({ status, checkInTime, checkOutTime }: EmployeeDashboard['attendance']): {
  label: string;
  tone: BadgeTone;
} {
  if (status === 'CheckedOut' && checkOutTime) {
    return { label: `Checked out at ${shortTime(checkOutTime)}`, tone: 'brand' };
  }
  if (status === 'CheckedIn' && checkInTime) {
    return { label: `Checked in at ${shortTime(checkInTime)}`, tone: 'success' };
  }
  return { label: 'Not checked in', tone: 'neutral' };
}

export function OwnAttendanceCard({ attendance }: { attendance: EmployeeDashboard['attendance'] }) {
  const state = attendanceState(attendance);
  return (
    <Panel title="Today's attendance">
      <div className="flex flex-col items-start gap-2">
        <Badge tone={state.tone}>{state.label}</Badge>
        {attendance.status === 'CheckedOut' && attendance.checkInTime && (
          <span className="text-sm text-ink-600">
            Checked in at {shortTime(attendance.checkInTime)}
          </span>
        )}
        {attendance.status === 'CheckedOut' && attendance.workingHours !== null && (
          <span className="text-sm text-ink-600">
            Hours worked today:{' '}
            <strong className="font-semibold text-ink-900">
              {formatWorkingHours(attendance.workingHours)}
            </strong>
          </span>
        )}
        {attendance.status === 'NotCheckedIn' && (
          <span className="text-sm text-ink-600">No check-in recorded today.</span>
        )}
      </div>
      <CardLink to="/attendance">Go to attendance</CardLink>
    </Panel>
  );
}

export function OwnRequestsCard({ requests }: { requests: EmployeeDashboard['requests'] }) {
  return (
    <Panel title="My requests" description="Leave, loan and permission requests">
      <StatList
        stats={[
          { label: 'Pending', value: requests.pending },
          { label: 'Approved', value: requests.approved },
          { label: 'Rejected', value: requests.rejected },
        ]}
      />
      <CardLink to="/requests">View my requests</CardLink>
    </Panel>
  );
}

type ScopeDashboard = ManagerDashboard | AdminDashboard;

const SCOPE_NAME: Record<ScopeDashboard['scope'], string> = {
  team: 'Team',
  company: 'Company',
};

const SCOPE_DESCRIPTION: Record<ScopeDashboard['scope'], string> = {
  team: 'Active employees you manage',
  company: 'All active employees',
};

export function ScopeAttendanceCard({
  scope,
  attendance,
}: Pick<ScopeDashboard, 'scope' | 'attendance'>) {
  return (
    <Panel
      title={`${SCOPE_NAME[scope]} attendance today`}
      description={SCOPE_DESCRIPTION[scope]}
    >
      <StatList
        stats={[
          { label: 'Total', value: attendance.totalEmployees },
          { label: 'Checked in', value: attendance.checkedIn },
          { label: 'Checked out', value: attendance.checkedOut },
          { label: 'Not checked in', value: attendance.notCheckedIn },
        ]}
      />
    </Panel>
  );
}

export function PendingRequestsCard({
  scope,
  pending,
}: {
  scope: ScopeDashboard['scope'];
  pending: ScopeDashboard['requests']['pending'];
}) {
  return (
    <Panel
      title="Pending requests"
      description={
        scope === 'team' ? 'Waiting for your decision' : 'Waiting for a decision in the company'
      }
    >
      <StatList
        stats={[
          { label: 'Total', value: pending.total },
          { label: 'Leave', value: pending.leave },
          { label: 'Loan', value: pending.loan },
          { label: 'Permission', value: pending.permission },
        ]}
      />
      <CardLink to="/requests/pending">Review pending requests</CardLink>
    </Panel>
  );
}
