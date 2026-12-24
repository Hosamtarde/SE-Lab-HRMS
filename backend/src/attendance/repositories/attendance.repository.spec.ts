import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';
import { AttendanceRecord } from '../entities/attendance-record.entity';
import {
  AttendanceRepository,
  isDuplicateRecordError,
} from './attendance.repository';

const queryError = (driverError: object) =>
  new QueryFailedError('INSERT ...', [], driverError as Error);

describe('isDuplicateRecordError', () => {
  it('is true for the MySQL duplicate key error', () => {
    expect(isDuplicateRecordError(queryError({ code: 'ER_DUP_ENTRY' }))).toBe(
      true,
    );
  });

  it.each<[string, unknown]>([
    ['another database error', queryError({ code: 'ER_LOCK_DEADLOCK' })],
    ['a query error without a code', queryError({})],
    ['a plain error', new Error('ER_DUP_ENTRY')],
    ['a value that is not an error', 'ER_DUP_ENTRY'],
  ])('is false for %s', (_, error) => {
    expect(isDuplicateRecordError(error)).toBe(false);
  });
});

describe('AttendanceRepository', () => {
  const records = {
    insert: jest.fn(),
    findOneOrFail: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const name of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'innerJoin',
    'leftJoin',
    'orderBy',
    'addOrderBy',
  ]) {
    builder[name] = (...args: unknown[]) => {
      calls.push([name, args]);
      return builder;
    };
  }
  builder.getRawMany = jest.fn();
  const users = { createQueryBuilder: jest.fn(() => builder) };
  const repository = new AttendanceRepository(
    records as unknown as Repository<AttendanceRecord>,
    users as unknown as Repository<User>,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    calls.length = 0;
  });

  it('reads back the inserted check-in by its new id', async () => {
    const saved = { attendanceId: 30, checkInTime: '08:00:00' };
    records.insert.mockResolvedValue({ identifiers: [{ attendanceId: 30 }] });
    records.findOneOrFail.mockResolvedValue(saved);

    await expect(
      repository.createCheckIn(12, '2026-03-10', '08:00:00'),
    ).resolves.toBe(saved);

    expect(records.insert).toHaveBeenCalledWith({
      userId: 12,
      attendanceDate: '2026-03-10',
      checkInTime: '08:00:00',
    });
    expect(records.findOneOrFail).toHaveBeenCalledWith(
      expect.objectContaining({ where: { attendanceId: 30 } }),
    );
  });

  it('lets the duplicate key error of a second check-in reach the service', async () => {
    const duplicate = queryError({ code: 'ER_DUP_ENTRY' });
    records.insert.mockRejectedValue(duplicate);

    await expect(
      repository.createCheckIn(12, '2026-03-10', '08:00:00'),
    ).rejects.toBe(duplicate);
    expect(records.findOneOrFail).not.toHaveBeenCalled();
  });

  it('reads the record of one user on one day', async () => {
    records.findOne.mockResolvedValue(null);

    await expect(repository.findOfDay(12, '2026-03-10')).resolves.toBeNull();
    expect(records.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 12, attendanceDate: '2026-03-10' },
      }),
    );
  });

  describe('setCheckOut', () => {
    it('writes the time and the hours only on a record without a check-out', async () => {
      records.update.mockResolvedValue({ affected: 1 });

      await expect(repository.setCheckOut(30, '16:00:00', 8)).resolves.toBe(
        true,
      );
      expect(records.update).toHaveBeenCalledWith(
        { attendanceId: 30, checkOutTime: IsNull() },
        { checkOutTime: '16:00:00', workingHours: 8 },
      );
    });

    it.each([0, undefined])(
      'returns false when no row was changed (affected %s)',
      async (affected) => {
        records.update.mockResolvedValue({ affected });

        await expect(repository.setCheckOut(30, '16:00:00', 8)).resolves.toBe(
          false,
        );
      },
    );
  });

  describe('findTeamOfDay', () => {
    const conditions = () =>
      calls
        .filter(([name]) => name === 'where' || name === 'andWhere')
        .map(([, args]) => args);
    const rows = [{ userId: '3', firstName: 'Team', lastName: 'Employee' }];

    beforeEach(() => {
      (builder.getRawMany as jest.Mock).mockResolvedValue(rows);
    });

    it('lists every active employee of the company with the record of the day for the HR Admin', async () => {
      await expect(repository.findTeamOfDay(null, '2026-03-10')).resolves.toBe(
        rows,
      );

      expect(users.createQueryBuilder).toHaveBeenCalledWith('employee');
      expect(calls).toContainEqual([
        'leftJoin',
        [
          AttendanceRecord,
          'record',
          'record.user_id = employee.user_id AND record.attendance_date = :attendanceDate',
          { attendanceDate: '2026-03-10' },
        ],
      ]);
      expect(calls).toContainEqual([
        'innerJoin',
        [EmployeeProfile, 'profile', 'profile.user_id = employee.user_id'],
      ]);
      expect(conditions()).toEqual([
        ['employee.status = :active', { active: true }],
      ]);
      expect(calls.filter(([name]) => name.endsWith('rderBy'))).toEqual([
        ['orderBy', ['employee.first_name', 'ASC']],
        ['addOrderBy', ['employee.last_name', 'ASC']],
        ['addOrderBy', ['employee.user_id', 'ASC']],
      ]);
    });

    it('keeps only the team of a manager, without the manager, and one employee when asked', async () => {
      await repository.findTeamOfDay(2, '2026-03-10', 3);

      expect(conditions()).toEqual([
        ['employee.status = :active', { active: true }],
        ['profile.manager_id = :managerId', { managerId: 2 }],
        ['employee.user_id <> :managerId', { managerId: 2 }],
        ['employee.user_id = :userId', { userId: 3 }],
      ]);
    });
  });
});
