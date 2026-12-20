import { DataSource, EntityTarget, ObjectLiteral } from 'typeorm';
import { AttendanceRecord } from '../src/attendance/entities/attendance-record.entity';
import { RequestStatus } from '../src/common/enums/request-status.enum';
import { Role } from '../src/common/enums/role.enum';
import AppDataSource from '../src/database/data-source';
import { User } from '../src/employees/entities/user.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { LeaveRequest } from '../src/requests/entities/leave-request.entity';
import { LoanRequest } from '../src/requests/entities/loan-request.entity';
import { PermissionRequest } from '../src/requests/entities/permission-request.entity';

const UNKNOWN_USER_ID = 999999;

interface TableCase {
  table: string;
  entity: EntityTarget<ObjectLiteral>;
  columns: string[];
  row: ObjectLiteral;
}

const ATTENDANCE: TableCase = {
  table: 'attendance_records',
  entity: AttendanceRecord,
  columns: [
    'attendance_id',
    'user_id',
    'attendance_date',
    'check_in_time',
    'check_out_time',
    'working_hours',
    'created_at',
  ],
  row: { attendanceDate: '2026-01-05' },
};

const REQUESTS: TableCase[] = [
  {
    table: 'leave_requests',
    entity: LeaveRequest,
    columns: [
      'leave_request_id',
      'user_id',
      'leave_type',
      'start_date',
      'end_date',
      'reason',
      'request_status',
      'approved_by',
      'created_at',
    ],
    row: {
      leaveType: 'Annual',
      startDate: '2026-01-05',
      endDate: '2026-01-06',
    },
  },
  {
    table: 'loan_requests',
    entity: LoanRequest,
    columns: [
      'loan_id',
      'user_id',
      'loan_amount',
      'reason',
      'request_status',
      'approved_by',
      'created_at',
    ],
    row: { loanAmount: '1500.50' },
  },
  {
    table: 'permission_requests',
    entity: PermissionRequest,
    columns: [
      'permission_id',
      'user_id',
      'permission_date',
      'start_time',
      'end_time',
      'reason',
      'request_status',
      'approved_by',
      'created_at',
    ],
    row: {
      permissionDate: '2026-01-05',
      startTime: '10:00:00',
      endTime: '11:30:00',
    },
  },
];

const NOTIFICATIONS: TableCase = {
  table: 'notifications',
  entity: Notification,
  columns: [
    'notification_id',
    'user_id',
    'title',
    'message',
    'notification_type',
    'is_read',
    'created_at',
  ],
  row: { title: 'Request update', message: 'Your request was processed' },
};

const ALL_TABLES = [ATTENDANCE, ...REQUESTS, NOTIFICATIONS];

describe('Attendance, request and notification tables (e2e)', () => {
  let dataSource: DataSource;
  let userId: number;

  beforeAll(async () => {
    // This suite empties the database, so refuse anything but a test database.
    const database = String(AppDataSource.options.database);
    if (!database.endsWith('_test')) {
      throw new Error(`Refusing to reset non-test database "${database}"`);
    }

    dataSource = await AppDataSource.initialize();
    await dataSource.dropDatabase();
    await dataSource.runMigrations();

    const user = await dataSource.manager.save(User, {
      firstName: 'Test',
      lastName: 'Employee',
      email: 'schema-test@hrms.local',
      password: 'not-a-real-hash',
      role: Role.Employee,
    });
    userId = user.userId;
  }, 60000);

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  it.each(ALL_TABLES)(
    'creates $table with the expected columns',
    async ({ table, columns }) => {
      const rows: { name: string }[] = await dataSource.query(
        'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
        [table],
      );
      expect(rows.map((row) => row.name).sort()).toEqual([...columns].sort());
    },
  );

  it('matches the entities exactly', async () => {
    const diff = await dataSource.driver.createSchemaBuilder().log();
    expect(diff.upQueries.map((query) => query.query)).toEqual([]);
  });

  it('indexes attendance_records on user_id and attendance_date', async () => {
    const rows: { columns: string }[] = await dataSource.query(
      "SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columns FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance_records' GROUP BY INDEX_NAME",
    );
    expect(rows.map((row) => row.columns)).toContain('user_id,attendance_date');
  });

  it.each(ALL_TABLES)(
    'rejects an unknown user_id in $table',
    async ({ entity, row }) => {
      await expect(
        dataSource.manager.insert(entity, { ...row, userId: UNKNOWN_USER_ID }),
      ).rejects.toMatchObject({ code: 'ER_NO_REFERENCED_ROW_2' });
    },
  );

  it.each(REQUESTS)(
    'rejects an unknown approved_by in $table',
    async ({ entity, row }) => {
      await expect(
        dataSource.manager.insert(entity, {
          ...row,
          userId,
          approvedBy: UNKNOWN_USER_ID,
        }),
      ).rejects.toMatchObject({ code: 'ER_NO_REFERENCED_ROW_2' });
    },
  );

  it('saves an attendance record with empty times', async () => {
    await dataSource.manager.insert(AttendanceRecord, {
      ...ATTENDANCE.row,
      userId,
    });
    const saved = await dataSource.manager.findOneByOrFail(AttendanceRecord, {
      userId,
    });
    expect(saved).toMatchObject({
      ...ATTENDANCE.row,
      checkInTime: null,
      checkOutTime: null,
      workingHours: null,
    });
    expect(saved.createdAt).toBeInstanceOf(Date);
  });

  it.each(REQUESTS)(
    'defaults request_status to Pending in $table',
    async ({ entity, row }) => {
      await dataSource.manager.insert(entity, { ...row, userId });
      const saved = await dataSource.manager.findOneByOrFail(entity, {
        userId,
      });
      expect(saved).toMatchObject({
        ...row,
        requestStatus: RequestStatus.Pending,
        approvedBy: null,
      });
      expect(saved.createdAt).toBeInstanceOf(Date);
    },
  );

  it('defaults is_read to false in notifications', async () => {
    await dataSource.manager.insert(Notification, {
      ...NOTIFICATIONS.row,
      userId,
    });
    const saved = await dataSource.manager.findOneByOrFail(Notification, {
      userId,
    });
    expect(saved.isRead).toBe(false);
    expect(saved.createdAt).toBeInstanceOf(Date);
  });
});
