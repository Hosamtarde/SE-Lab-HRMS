import { useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';
import type { TeamAttendanceItem, TeamAttendanceStatus } from '../../api/attendance';
import { useApi } from '../../hooks/useApi';
import { formatWorkingHours, shortTime } from '../../lib/format';
import {
  Badge,
  DataTable,
  EmptyState,
  ErrorState,
  FilterBar,
  Input,
  Pagination,
  Panel,
  PersonCell,
  Select,
  SkeletonRows,
  type BadgeTone,
} from '../ui';

const STATUS: Record<TeamAttendanceStatus, { label: string; tone: BadgeTone }> = {
  not_checked_in: { label: 'Not checked in', tone: 'neutral' },
  checked_in: { label: 'Checked in', tone: 'success' },
  checked_out: { label: 'Checked out', tone: 'brand' },
};

const PAGE_SIZE = 10;

interface TeamAttendancePanelProps {
  today: string;
  everyone: boolean;
}

export function TeamAttendancePanel({ today, everyone }: TeamAttendancePanelProps) {
  const [day, setDay] = useState(today);
  const [userId, setUserId] = useState('');
  const [people, setPeople] = useState<TeamAttendanceItem[] | null>(null);
  const [page, setPage] = useState(1);
  const path = `/attendance?date=${day}${userId ? `&userId=${userId}` : ''}`;
  const team = useApi<TeamAttendanceItem[]>(path);
  const rows = team.data ?? [];

  if (!userId && team.data && team.data !== people) {
    setPeople(team.data);
  }

  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)));
  const notIn = rows.filter((row) => row.status === 'not_checked_in').length;

  let content;
  if (team.loading) {
    content = <SkeletonRows rows={3} />;
  } else if (team.error) {
    content = (
      <ErrorState
        title="Could not load the team attendance"
        description={team.error}
        onRetry={team.reload}
      />
    );
  } else if (rows.length === 0) {
    content = (
      <EmptyState
        icon={CalendarCheck2}
        title={everyone ? 'No active employees' : 'No employees in your team'}
        description={
          everyone
            ? undefined
            : 'Employees assigned to you are listed here with their check-in and check-out.'
        }
      />
    );
  } else {
    content = (
      <>
        <DataTable
          caption="Team attendance"
          rows={rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)}
          rowKey={(row) => row.userId}
          columns={[
            {
              key: 'employee',
              header: 'Employee',
              mobile: 'primary',
              cell: (row) => <PersonCell name={row.fullName} subtitle={row.departmentName} />,
            },
            {
              key: 'in',
              header: 'Check-in',
              cell: (row) => (
                <span className="tabular">
                  {row.checkInTime ? shortTime(row.checkInTime) : '—'}
                </span>
              ),
            },
            {
              key: 'out',
              header: 'Check-out',
              cell: (row) => (
                <span className="tabular">
                  {row.checkOutTime ? shortTime(row.checkOutTime) : '—'}
                </span>
              ),
            },
            {
              key: 'hours',
              header: 'Hours',
              cell: (row) => (
                <span className="tabular">
                  {row.workingHours === null ? '—' : formatWorkingHours(row.workingHours)}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              mobile: 'aside',
              cell: (row) => (
                <Badge tone={STATUS[row.status].tone} dot>
                  {STATUS[row.status].label}
                </Badge>
              ),
            },
          ]}
        />
        <Pagination
          page={current}
          limit={PAGE_SIZE}
          total={rows.length}
          onChange={setPage}
          noun={['record', 'records']}
        />
      </>
    );
  }

  return (
    <Panel
      id="team-attendance"
      flush
      title="Team attendance"
      description={everyone ? 'Every active employee' : 'The employees you manage'}
    >
      <FilterBar>
        <label className="col-span-2 flex items-center gap-2 text-sm text-ink-600 sm:col-span-1">
          Day
          <Input
            type="date"
            value={day}
            max={today}
            onChange={(event) => {
              if (event.target.value) {
                setDay(event.target.value);
                setPage(1);
              }
            }}
            className="w-44"
          />
        </label>
        <Select
          aria-label="Employee"
          value={userId}
          onChange={(event) => {
            setUserId(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All employees</option>
          {(people ?? []).map((person) => (
            <option key={person.userId} value={person.userId}>
              {person.fullName}
            </option>
          ))}
        </Select>
        {team.data && <Badge tone="warning">{`Not checked in: ${notIn}`}</Badge>}
      </FilterBar>
      {content}
    </Panel>
  );
}
