import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { AttendanceRecord } from '../../attendance/entities/attendance-record.entity';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';
import { LeaveRequest } from '../../requests/entities/leave-request.entity';
import { LoanRequest } from '../../requests/entities/loan-request.entity';
import { PermissionRequest } from '../../requests/entities/permission-request.entity';
import { DashboardRepository } from './dashboard.repository';

// The project repositories are typed by entity; the fakes stand in for each.
type AnyRepository = Repository<User> &
  Repository<AttendanceRecord> &
  Repository<LeaveRequest> &
  Repository<LoanRequest> &
  Repository<PermissionRequest>;

// A query builder that records every call and resolves the terminal calls
// with the given results.
function fakeQueryBuilder(results: {
  rawMany?: unknown;
  rawOne?: unknown;
  count?: number;
}) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const name of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'groupBy',
    'innerJoin',
    'leftJoin',
  ]) {
    builder[name] = (...args: unknown[]) => {
      calls.push([name, args]);
      return builder;
    };
  }
  builder.getRawMany = () => Promise.resolve(results.rawMany);
  builder.getRawOne = () => Promise.resolve(results.rawOne);
  builder.getCount = () => Promise.resolve(results.count);
  return { builder, calls };
}

function fakeRepository(results: Parameters<typeof fakeQueryBuilder>[0]) {
  const query = fakeQueryBuilder(results);
  return {
    query,
    repository: {
      createQueryBuilder: jest.fn(() => query.builder),
      findOne: jest.fn(),
    },
  };
}

const teamJoined = (calls: [string, unknown[]][]) =>
  calls.some(
    ([name, args]) => name === 'innerJoin' && args[0] === EmployeeProfile,
  );

function build(parts: {
  users?: ReturnType<typeof fakeRepository>;
  attendance?: ReturnType<typeof fakeRepository>;
  leave?: ReturnType<typeof fakeRepository>;
  loan?: ReturnType<typeof fakeRepository>;
  permission?: ReturnType<typeof fakeRepository>;
}) {
  const repo = (part?: ReturnType<typeof fakeRepository>) =>
    (part ?? fakeRepository({})).repository as unknown as AnyRepository;
  return new DashboardRepository(
    repo(parts.users),
    repo(parts.attendance),
    repo(parts.leave),
    repo(parts.loan),
    repo(parts.permission),
  );
}

describe('DashboardRepository', () => {
  it('reads the own record of the day with only the times and hours', async () => {
    const attendance = fakeRepository({});
    attendance.repository.findOne.mockResolvedValue(null);

    await expect(
      build({ attendance }).findOwnAttendance(12, '2026-03-10'),
    ).resolves.toBeNull();
    expect(attendance.repository.findOne).toHaveBeenCalledWith({
      select: { checkInTime: true, checkOutTime: true, workingHours: true },
      where: { userId: 12, attendanceDate: '2026-03-10' },
    });
  });

  describe('countOwnRequestsByStatus', () => {
    it('adds up the counts of the three tables (the driver returns them as text)', async () => {
      const leave = fakeRepository({
        rawMany: [
          { status: RequestStatus.Pending, count: '2' },
          { status: RequestStatus.Rejected, count: '1' },
        ],
      });
      const loan = fakeRepository({
        rawMany: [{ status: RequestStatus.Approved, count: '3' }],
      });
      const permission = fakeRepository({
        rawMany: [
          { status: RequestStatus.Pending, count: '1' },
          { status: RequestStatus.Rejected, count: '4' },
        ],
      });

      await expect(
        build({ leave, loan, permission }).countOwnRequestsByStatus(12),
      ).resolves.toEqual({ pending: 3, approved: 3, rejected: 5 });
      for (const part of [leave, loan, permission]) {
        expect(part.query.calls).toContainEqual([
          'where',
          ['request.user_id = :userId', { userId: 12 }],
        ]);
      }
    });

    it('gives zeros when the user has no requests and ignores an unknown status', async () => {
      const leave = fakeRepository({
        rawMany: [{ status: 'Cancelled', count: '9' }],
      });
      const loan = fakeRepository({ rawMany: [] });
      const permission = fakeRepository({ rawMany: [] });

      await expect(
        build({ leave, loan, permission }).countOwnRequestsByStatus(12),
      ).resolves.toEqual({ pending: 0, approved: 0, rejected: 0 });
    });
  });

  describe('countAttendance', () => {
    it('converts the counts to numbers for the whole company', async () => {
      const users = fakeRepository({
        rawOne: { totalEmployees: '5', checkedIn: '3', checkedOut: '1' },
      });

      await expect(
        build({ users }).countAttendance(null, '2026-03-10'),
      ).resolves.toEqual({
        totalEmployees: 5,
        checkedIn: 3,
        checkedOut: 1,
      });
      expect(users.query.calls).toContainEqual([
        'where',
        ['employee.status = :active', { active: true }],
      ]);
      expect(teamJoined(users.query.calls)).toBe(false);
    });

    it('keeps only the team of a manager, without the manager', async () => {
      const users = fakeRepository({
        rawOne: { totalEmployees: '2', checkedIn: '0', checkedOut: '0' },
      });

      await build({ users }).countAttendance(5, '2026-03-10');

      expect(teamJoined(users.query.calls)).toBe(true);
      expect(users.query.calls).toContainEqual([
        'andWhere',
        ['employee.user_id <> :managerId', { managerId: 5 }],
      ]);
    });

    it('gives zeros when the query returns no row', async () => {
      const users = fakeRepository({ rawOne: undefined });

      await expect(
        build({ users }).countAttendance(5, '2026-03-10'),
      ).resolves.toEqual({
        totalEmployees: 0,
        checkedIn: 0,
        checkedOut: 0,
      });
    });
  });

  describe('countPending', () => {
    it.each<[string, number | null, boolean]>([
      ['the whole company', null, false],
      ['a team', 5, true],
    ])(
      'counts the Pending requests of active employees of %s',
      async (_, managerId, joined) => {
        const leave = fakeRepository({ count: 2 });
        const loan = fakeRepository({ count: 0 });
        const permission = fakeRepository({ count: 1 });

        await expect(
          build({ leave, loan, permission }).countPending(managerId),
        ).resolves.toEqual({
          leave: 2,
          loan: 0,
          permission: 1,
        });
        for (const part of [leave, loan, permission]) {
          expect(part.query.calls).toContainEqual([
            'andWhere',
            ['employee.status = :active', { active: true }],
          ]);
          expect(teamJoined(part.query.calls)).toBe(joined);
        }
      },
    );
  });
});
