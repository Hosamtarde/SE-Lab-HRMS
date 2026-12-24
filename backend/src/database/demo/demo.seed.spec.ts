import * as bcrypt from 'bcrypt';
import { DataSource, EntityManager, FindOperator } from 'typeorm';
import { AttendanceRecord } from '../../attendance/entities/attendance-record.entity';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { Role } from '../../common/enums/role.enum';
import { Department } from '../../employees/entities/department.entity';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { Payroll } from '../../payroll/entities/payroll.entity';
import { LeaveRequest } from '../../requests/entities/leave-request.entity';
import { LoanRequest } from '../../requests/entities/loan-request.entity';
import { PermissionRequest } from '../../requests/entities/permission-request.entity';
import seedDemo, { seedDemoData } from '../seeds/03-demo.seed';

type Row = Record<string, unknown>;
type Entity = abstract new () => unknown;

const ID_COLUMNS = new Map<Entity, string>([
  [User, 'userId'],
  [Department, 'departmentId'],
  [EmployeeProfile, 'profileId'],
  [AttendanceRecord, 'attendanceId'],
  [LeaveRequest, 'leaveRequestId'],
  [LoanRequest, 'loanId'],
  [PermissionRequest, 'permissionId'],
  [Payroll, 'payrollId'],
  [Notification, 'notificationId'],
]);

// A tiny in-memory EntityManager with the calls the seed uses.
function memoryManager() {
  const tables = new Map<Entity, Row[]>(
    [...ID_COLUMNS.keys()].map((entity) => [entity, []]),
  );
  const matches = (row: Row, where: Row) =>
    Object.entries(where).every(([column, value]) =>
      value instanceof FindOperator
        ? (value.value as unknown[]).includes(row[column])
        : row[column] === value,
    );
  const add = (entity: Entity, values: Row) => {
    const rows = tables.get(entity)!;
    const row = { [ID_COLUMNS.get(entity)!]: rows.length + 1, ...values };
    rows.push(row);
    return row;
  };
  const manager = {
    findOneBy: jest.fn((entity: Entity, where: Row) =>
      Promise.resolve(
        tables.get(entity)!.find((r) => matches(r, where)) ?? null,
      ),
    ),
    existsBy: jest.fn((entity: Entity, where: Row) =>
      Promise.resolve(tables.get(entity)!.some((r) => matches(r, where))),
    ),
    find: jest.fn((entity: Entity, { where }: { where: Row }) =>
      Promise.resolve(tables.get(entity)!.filter((r) => matches(r, where))),
    ),
    save: jest.fn((entity: Entity, values: Row) =>
      Promise.resolve(add(entity, values)),
    ),
    insert: jest.fn((entity: Entity, values: Row | Row[]) => {
      const rows = (Array.isArray(values) ? values : [values]).map((v) =>
        add(entity, v),
      );
      const id = ID_COLUMNS.get(entity)!;
      return Promise.resolve({
        identifiers: rows.map((r) => ({ [id]: r[id] })),
      });
    }),
  };
  return { tables, manager };
}

describe('demo seed', () => {
  const saved = { ...process.env };
  const NOW = new Date(2026, 11, 24, 11, 30, 0);
  let tables: Map<Entity, Row[]>;
  let manager: ReturnType<typeof memoryManager>['manager'];
  let dataSource: DataSource;

  function addSeedUser(email: string, role: Role, managerId: number) {
    const users = tables.get(User)!;
    const userId = users.length + 1;
    users.push({ userId, email, role, status: true, password: 'hash' });
    tables.get(EmployeeProfile)!.push({ userId, managerId });
    return userId;
  }

  beforeEach(() => {
    ({ tables, manager } = memoryManager());
    dataSource = {
      transaction: (work: (m: EntityManager) => Promise<void>) =>
        work(manager as unknown as EntityManager),
    } as unknown as DataSource;
    process.env.SEED_ADMIN_EMAIL = 'admin@hrms.local';
    process.env.SEED_MANAGER_EMAIL = 'manager@hrms.local';
    process.env.SEED_EMPLOYEE_EMAIL = 'employee@hrms.local';
    tables.get(Department)!.push({
      departmentId: 1,
      departmentName: 'Human Resources',
    });
    const admin = addSeedUser('admin@hrms.local', Role.HRAdmin, 1);
    const teamManager = addSeedUser('manager@hrms.local', Role.Manager, admin);
    addSeedUser('employee@hrms.local', Role.Employee, teamManager);
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it('does nothing unless RUN_DEMO_SEED is true', async () => {
    const transaction = jest.fn();
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    for (const value of [undefined, 'false', 'TRUE', '1']) {
      if (value === undefined) {
        delete process.env.RUN_DEMO_SEED;
      } else {
        process.env.RUN_DEMO_SEED = value;
      }
      await seedDemo({ transaction } as unknown as DataSource);
    }
    expect(transaction).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      'RUN_DEMO_SEED is not true, the demo data is skipped.',
    );
    log.mockRestore();
  });

  it('runs with the current time when RUN_DEMO_SEED is true', async () => {
    process.env.RUN_DEMO_SEED = 'true';
    await seedDemo(dataSource);
    expect(tables.get(User)).toHaveLength(17);
  });

  it('adds the demo story once, with unknown passwords', async () => {
    await seedDemoData(dataSource, NOW);
    const counts = () =>
      [...tables.entries()].map(([entity, rows]) => [entity.name, rows.length]);
    const first = counts();
    await seedDemoData(dataSource, NOW);
    expect(counts()).toEqual(first);

    const users = tables.get(User)!;
    expect(users).toHaveLength(17);
    expect(users.filter((u) => u.status === false)).toHaveLength(1);
    const extra = users.slice(3);
    for (const user of extra) {
      expect(user.email).toMatch(/@hrms\.local$/);
      expect(bcrypt.getRounds(String(user.password))).toBe(10);
    }
    expect(new Set(extra.map((u) => u.password)).size).toBe(extra.length);
    // The seed users keep their row as it was.
    expect(users[0]).toEqual({
      userId: 1,
      email: 'admin@hrms.local',
      role: Role.HRAdmin,
      status: true,
      password: 'hash',
    });
    // Missing departments are added once.
    expect(
      tables
        .get(Department)!
        .map((d) => d.departmentName)
        .sort(),
    ).toEqual([
      'Finance',
      'Human Resources',
      'Information Technology',
      'Sales',
    ]);
    expect(tables.get(EmployeeProfile)).toHaveLength(17);

    const requests = [
      ...tables.get(LeaveRequest)!,
      ...tables.get(LoanRequest)!,
      ...tables.get(PermissionRequest)!,
    ];
    expect(requests).toHaveLength(25);
    const decided = requests.filter(
      (r) => r.requestStatus !== RequestStatus.Pending,
    );
    expect(decided).toHaveLength(15);
    for (const r of requests) {
      expect(r.approvedBy === null).toBe(
        r.requestStatus === RequestStatus.Pending,
      );
      expect(r.approvedBy).not.toBe(r.userId);
    }
    const notifications = tables.get(Notification)!;
    expect(
      notifications.filter((n) => n.notificationType === 'request'),
    ).toHaveLength(15);
    expect(tables.get(Payroll)).toHaveLength(48);
    expect(tables.get(AttendanceRecord)!.length).toBeGreaterThan(180);
  });

  it('keeps existing rows and only adds what is missing', async () => {
    const employeeId = 3;
    tables.get(Payroll)!.push({
      payrollId: 1,
      userId: employeeId,
      salaryMonth: '2026-11-01',
      basicSalary: 1,
      bonuses: 0,
      deductions: 0,
      netSalary: 1,
      paymentStatus: 'Unpaid',
      generatedAt: new Date(2026, 10, 25),
      paidAt: null,
    });
    tables.get(LoanRequest)!.push({
      loanId: 1,
      userId: employeeId,
      reason: 'Car down payment',
      requestStatus: RequestStatus.Pending,
      approvedBy: null,
    });
    await seedDemoData(dataSource, NOW);

    expect(tables.get(Payroll)!.filter((p) => p.userId === employeeId)).toEqual(
      [
        expect.objectContaining({ payrollId: 1, basicSalary: 1 }),
        expect.objectContaining({ salaryMonth: '2026-09-01' }),
        expect.objectContaining({ salaryMonth: '2026-10-01' }),
      ],
    );
    expect(tables.get(LoanRequest)![0]).toMatchObject({
      requestStatus: RequestStatus.Pending,
    });
    // The existing payslip gets its "Payslip issued" notification.
    expect(
      tables
        .get(Notification)!
        .filter(
          (n) =>
            n.userId === employeeId &&
            n.message === 'Your payslip for November 2026 was issued.',
        ),
    ).toHaveLength(1);
    // The request that already existed is neither added nor notified again.
    expect(
      tables
        .get(Notification)!
        .filter(
          (n) => n.userId === employeeId && n.title === 'Loan request rejected',
        ),
    ).toHaveLength(0);
  });

  it('needs the users of the core seed', async () => {
    delete process.env.SEED_MANAGER_EMAIL;
    await expect(seedDemoData(dataSource, NOW)).rejects.toThrow(
      'SEED_MANAGER_EMAIL',
    );
    process.env.SEED_MANAGER_EMAIL = 'nobody@hrms.local';
    await expect(seedDemoData(dataSource, NOW)).rejects.toThrow(
      'RUN_SEED=true',
    );
  });
});
