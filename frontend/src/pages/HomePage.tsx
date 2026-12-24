import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck2,
  ClipboardCheck,
  FileText,
  Inbox,
  LogIn,
  LogOut,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  getDashboard,
  type AdminDashboard,
  type Dashboard,
  type EmployeeDashboard,
  type ManagerDashboard,
} from '../api/dashboard';
import type { Payslip } from '../api/payroll';
import { useAuth } from '../auth/useAuth';
import {
  ButtonLink,
  EmptyState,
  ErrorState,
  HeroBanner,
  Panel,
  RankedBars,
  SegmentedBar,
  Skeleton,
  StatCard,
  StatCardSkeleton,
  WorkdayRibbon,
  heroOutline,
  heroSolid,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { formatWorkingHours, greetingFor, shortTime, todayLabel } from '../lib/format';
import { formatMonth } from '../lib/money';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const isDashboard = (value: unknown): value is Dashboard =>
  typeof value === 'object' &&
  value !== null &&
  ['self', 'team', 'company'].includes((value as { scope?: unknown }).scope as string);

const statGrid = 'grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2 xl:grid-cols-4';
const panelGrid = 'grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2';
const TEAM_ATTENDANCE = '/attendance#team-attendance';

function LatestPayCard() {
  const payslips = useApi<Payslip[]>('/payroll/me');
  if (payslips.loading) {
    return <StatCardSkeleton />;
  }
  const latest = payslips.data?.[0];
  return (
    <StatCard
      label="Latest net pay"
      value={Math.round(latest?.netSalary ?? 0)}
      hint={
        latest
          ? formatMonth(latest.salaryMonth)
          : payslips.error
            ? 'Not available right now'
            : 'No payslips yet'
      }
      to={latest ? `/payroll/payslips/${latest.payrollId}` : '/payroll/me'}
    />
  );
}

function ViewAll({ to, children = 'View all' }: { to: string; children?: string }) {
  return (
    <Link to={to} className="rounded-control text-sm font-medium text-brand-700 hover:underline">
      {children}
    </Link>
  );
}

function employeeSummary({
  status,
  checkInTime,
  checkOutTime,
  workingHours,
}: EmployeeDashboard['attendance']) {
  if (status === 'CheckedOut' && checkOutTime) {
    return workingHours === null
      ? `You checked out at ${shortTime(checkOutTime)}.`
      : `You checked out at ${shortTime(checkOutTime)} after ${formatWorkingHours(workingHours)} of work today.`;
  }
  if (status === 'CheckedIn' && checkInTime) {
    return `You checked in at ${shortTime(checkInTime)}. Remember to check out at the end of your day.`;
  }
  return 'You have not checked in yet today.';
}

function scopeSummary({ attendance, requests }: ManagerDashboard | AdminDashboard) {
  const present = attendance.checkedIn + attendance.checkedOut;
  const waiting =
    requests.pending.total === 0
      ? 'No requests are waiting for a decision'
      : `${requests.pending.total} ${requests.pending.total === 1 ? 'request is' : 'requests are'} waiting for a decision`;
  return `${waiting}, and ${present} of ${attendance.totalEmployees} employees checked in today.`;
}

function EmployeeHeroActions({
  attendance,
}: {
  attendance: EmployeeDashboard['attendance'] | null;
}) {
  return (
    <>
      {attendance?.status === 'NotCheckedIn' && (
        <ButtonLink to="/attendance" size="lg" icon={LogIn} className={heroSolid}>
          Check in
        </ButtonLink>
      )}
      {attendance?.status === 'CheckedIn' && (
        <ButtonLink to="/attendance" size="lg" icon={LogOut} className={heroSolid}>
          Check out
        </ButtonLink>
      )}
      <ButtonLink to="/requests" size="lg" icon={FileText} className={heroOutline}>
        New request
      </ButtonLink>
    </>
  );
}

function ScopeHeroActions({ company }: { company: boolean }) {
  return company ? (
    <>
      <ButtonLink to="/employees/new" size="lg" icon={UserPlus} className={heroSolid}>
        Add employee
      </ButtonLink>
      <ButtonLink to="/requests/pending" size="lg" icon={ClipboardCheck} className={heroOutline}>
        Review requests
      </ButtonLink>
    </>
  ) : (
    <>
      <ButtonLink to="/requests/pending" size="lg" icon={ClipboardCheck} className={heroSolid}>
        Review requests
      </ButtonLink>
      <ButtonLink to="/attendance" size="lg" icon={CalendarCheck2} className={heroOutline}>
        My attendance
      </ButtonLink>
    </>
  );
}

function EmployeeContent({ dashboard, now }: { dashboard: EmployeeDashboard; now: Date }) {
  const { attendance, requests } = dashboard;
  const total = requests.pending + requests.approved + requests.rejected;
  return (
    <>
      <div className={statGrid}>
        <StatCard
          label="Pending"
          value={requests.pending}
          hint="Waiting for a decision"
          to="/requests"
        />
        <StatCard
          label="Approved"
          value={requests.approved}
          hint="Accepted by your manager"
          to="/requests"
        />
        <StatCard label="Rejected" value={requests.rejected} hint="Not accepted" to="/requests" />
        <LatestPayCard />
      </div>
      <div className={panelGrid}>
        <Panel
          title="Today's attendance"
          description={todayLabel(now)}
          actions={<ViewAll to="/attendance">Open attendance</ViewAll>}
        >
          {attendance.checkInTime && attendance.status !== 'NotCheckedIn' ? (
            <>
              <WorkdayRibbon
                checkIn={attendance.checkInTime}
                checkOut={attendance.status === 'CheckedOut' ? attendance.checkOutTime : null}
                now={now}
              />
              <p className="mt-3 text-sm text-ink-600">
                {attendance.status === 'CheckedOut' && attendance.checkOutTime
                  ? `Checked in at ${shortTime(attendance.checkInTime)}, checked out at ${shortTime(attendance.checkOutTime)}.`
                  : `Checked in at ${shortTime(attendance.checkInTime)}.`}
                {attendance.status === 'CheckedOut' && attendance.workingHours !== null && (
                  <>
                    {' '}
                    Hours worked today:{' '}
                    <strong className="font-semibold text-ink-900">
                      {formatWorkingHours(attendance.workingHours)}
                    </strong>
                  </>
                )}
              </p>
            </>
          ) : (
            <EmptyState
              compact
              icon={CalendarCheck2}
              title="Not checked in yet"
              description="No check-in recorded today."
              action={
                <ButtonLink to="/attendance" size="sm" icon={LogIn}>
                  Check in
                </ButtonLink>
              }
            />
          )}
        </Panel>
        <Panel
          title="My requests"
          description="Leave, loan and permission requests"
          actions={<ViewAll to="/requests" />}
        >
          {total === 0 ? (
            <EmptyState
              compact
              icon={FileText}
              title="No requests yet"
              action={
                <ButtonLink to="/requests" size="sm" icon={FileText}>
                  New request
                </ButtonLink>
              }
            />
          ) : (
            <SegmentedBar
              label="My requests by status"
              segments={[
                {
                  label: 'Pending',
                  value: requests.pending,
                  className: 'bg-warning',
                },
                {
                  label: 'Approved',
                  value: requests.approved,
                  className: 'bg-success',
                },
                {
                  label: 'Rejected',
                  value: requests.rejected,
                  className: 'bg-danger',
                },
              ]}
            />
          )}
        </Panel>
      </div>
    </>
  );
}

function ScopeContent({ dashboard }: { dashboard: ManagerDashboard | AdminDashboard }) {
  const { attendance, requests } = dashboard;
  const company = dashboard.scope === 'company';
  const present = attendance.checkedIn + attendance.checkedOut;
  const rate = attendance.totalEmployees
    ? Math.round((present / attendance.totalEmployees) * 100)
    : 0;
  return (
    <>
      <div className={statGrid}>
        {company ? (
          <StatCard
            label="Active employees"
            value={attendance.totalEmployees}
            hint="In the whole company"
            to="/employees"
          />
        ) : (
          <StatCard
            label="Team members"
            value={attendance.totalEmployees}
            hint="Active employees you manage"
            to={TEAM_ATTENDANCE}
          />
        )}
        <StatCard
          label="Present today"
          value={rate}
          suffix="%"
          hint={`${present} of ${attendance.totalEmployees} checked in`}
          to={TEAM_ATTENDANCE}
        />
        <StatCard
          label="Pending requests"
          value={requests.pending.total}
          hint={requests.pending.total ? 'Waiting for a decision' : 'Nothing is waiting'}
          to="/requests/pending"
        />
        <StatCard
          label="Not checked in"
          value={attendance.notCheckedIn}
          hint={`${attendance.checkedOut} already checked out`}
          to={TEAM_ATTENDANCE}
        />
      </div>
      <div className={panelGrid}>
        <Panel
          title={`${company ? 'Company' : 'Team'} attendance today`}
          description={company ? 'All active employees' : 'Active employees you manage'}
          actions={<ViewAll to={TEAM_ATTENDANCE}>Team attendance</ViewAll>}
        >
          {attendance.totalEmployees === 0 ? (
            <EmptyState compact icon={Users} title="No active employees" />
          ) : (
            <SegmentedBar
              label={`${company ? 'Company' : 'Team'} attendance today`}
              segments={[
                {
                  label: 'Checked in',
                  value: attendance.checkedIn,
                  className: 'bg-brand-600',
                },
                {
                  label: 'Checked out',
                  value: attendance.checkedOut,
                  className: 'bg-brand-300',
                },
                {
                  label: 'Not checked in',
                  value: attendance.notCheckedIn,
                  className: 'bg-ink-300',
                },
              ]}
            />
          )}
        </Panel>
        <Panel
          title="Pending requests"
          description={
            company ? 'Waiting for a decision in the company' : 'Waiting for your decision'
          }
          actions={<ViewAll to="/requests/pending" />}
        >
          {requests.pending.total === 0 ? (
            <EmptyState compact icon={Inbox} title="No pending requests" />
          ) : (
            <RankedBars
              items={[
                { label: 'Leave', value: requests.pending.leave },
                { label: 'Loan', value: requests.pending.loan },
                { label: 'Permission', value: requests.pending.permission },
              ]}
            />
          )}
        </Panel>
      </div>
    </>
  );
}

function LoadingContent() {
  return (
    <div className="flex flex-col gap-8" role="status">
      <span className="sr-only">Loading...</span>
      <div className={statGrid}>
        {[0, 1, 2, 3].map((key) => (
          <StatCardSkeleton key={key} />
        ))}
      </div>
      <div className={panelGrid}>
        {[0, 1].map((key) => (
          <Panel key={key}>
            <div className="flex flex-col gap-3" aria-hidden="true">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-full rounded-full" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}

export function HomePage() {
  const { user } = useAuth();
  const [now] = useState(() => new Date());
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

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    return fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const ready = !loading && !error && dashboard ? dashboard : null;
  const employee = user?.role === 'Employee';

  let summary: ReactNode;
  if (ready) {
    summary = ready.scope === 'self' ? employeeSummary(ready.attendance) : scopeSummary(ready);
  } else if (loading) {
    summary = (
      <span
        className="inline-block h-4 w-72 max-w-full animate-shimmer rounded-control bg-white/20"
        aria-hidden="true"
      />
    );
  } else {
    summary = "Today's summary is not available right now.";
  }

  let content: ReactNode;
  if (loading) {
    content = <LoadingContent />;
  } else if (!ready) {
    content = (
      <Panel>
        <ErrorState
          title="Could not load the dashboard"
          description={error}
          onRetry={() => void load()}
        />
      </Panel>
    );
  } else if (ready.scope === 'self') {
    content = <EmployeeContent dashboard={ready} now={now} />;
  } else {
    content = <ScopeContent dashboard={ready} />;
  }

  return (
    <div className="flex flex-col gap-8">
      <HeroBanner
        eyebrow={todayLabel(now)}
        title={`${greetingFor(now)}, ${user?.firstName ?? ''}`}
        summary={summary}
        actions={
          employee ? (
            <EmployeeHeroActions attendance={ready?.scope === 'self' ? ready.attendance : null} />
          ) : (
            <ScopeHeroActions company={user?.role === 'HR Admin'} />
          )
        }
      />
      {content}
    </div>
  );
}
