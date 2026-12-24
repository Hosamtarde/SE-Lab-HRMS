import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../common/enums/role.enum';
import { Test } from '@nestjs/testing';
import { QueryFailedError } from 'typeorm';
import { AttendanceService } from './attendance.service';
import { Clock, LocalMoment } from './clock';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { AttendanceRepository } from './repositories/attendance.repository';

const USER_ID = 12;
const TODAY = '2026-03-10';

function record(changes: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    attendanceId: 5,
    userId: USER_ID,
    attendanceDate: TODAY,
    checkInTime: '08:30:00',
    checkOutTime: null,
    workingHours: null,
    ...changes,
  } as AttendanceRecord;
}

// What TypeORM throws when MySQL rejects an insert on a unique index.
function duplicateEntryError(): QueryFailedError {
  const driverError = Object.assign(
    new Error(
      "Duplicate entry '12-2026-03-10' for key 'IDX_ea65ccd7b401c87400170af2d8'",
    ),
    { code: 'ER_DUP_ENTRY', errno: 1062 },
  );
  return new QueryFailedError(
    'INSERT INTO attendance_records',
    [],
    driverError,
  );
}

describe('AttendanceService', () => {
  let service: AttendanceService;
  let now: LocalMoment;

  const attendance = {
    createCheckIn: jest.fn(),
    findOfDay: jest.fn(),
    setCheckOut: jest.fn(),
    findTeamOfDay: jest.fn(),
  };
  const clock = { now: jest.fn(() => now) };

  beforeEach(async () => {
    jest.clearAllMocks();
    now = { date: TODAY, time: '16:45:10' };
    attendance.findOfDay.mockResolvedValue(null);
    attendance.setCheckOut.mockResolvedValue(true);

    const moduleRef = await Test.createTestingModule({
      providers: [
        AttendanceService,
        { provide: AttendanceRepository, useValue: attendance },
        { provide: Clock, useValue: clock },
      ],
    }).compile();
    service = moduleRef.get(AttendanceService);
  });

  async function expectError(
    promise: Promise<unknown>,
    type: typeof BadRequestException | typeof ConflictException,
    message: string,
  ) {
    const error = await promise.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(type);
    expect((error as Error).message).toBe(message);
  }

  describe('checkIn', () => {
    it("creates the record with the clock's date and time", async () => {
      now = { date: TODAY, time: '08:30:00' };
      attendance.createCheckIn.mockResolvedValue(record());

      const result = await service.checkIn(USER_ID);

      expect(attendance.findOfDay).toHaveBeenCalledWith(USER_ID, TODAY);
      expect(attendance.createCheckIn).toHaveBeenCalledWith(
        USER_ID,
        TODAY,
        '08:30:00',
      );
      expect(result).toEqual({
        attendanceId: 5,
        attendanceDate: TODAY,
        checkInTime: '08:30:00',
        checkOutTime: null,
        workingHours: null,
      });
    });

    it.each([
      ['checked in', record()],
      ['checked out', record({ checkOutTime: '12:00:00' })],
    ])(
      'answers 409 when the user has already %s today',
      async (_, existing) => {
        attendance.findOfDay.mockResolvedValue(existing);

        await expectError(
          service.checkIn(USER_ID),
          ConflictException,
          'You have already checked in today',
        );
        expect(attendance.createCheckIn).not.toHaveBeenCalled();
      },
    );

    it('answers 409 when the database rejects a duplicate record', async () => {
      attendance.createCheckIn.mockRejectedValue(duplicateEntryError());

      await expectError(
        service.checkIn(USER_ID),
        ConflictException,
        'You have already checked in today',
      );
    });

    it('passes on other database errors', async () => {
      const failure = new QueryFailedError(
        'INSERT INTO attendance_records',
        [],
        Object.assign(new Error('Lost connection'), {
          code: 'PROTOCOL_CONNECTION_LOST',
        }),
      );
      attendance.createCheckIn.mockRejectedValue(failure);

      await expect(service.checkIn(USER_ID)).rejects.toBe(failure);
    });

    it('lets the same user check in again on the next day', async () => {
      attendance.findOfDay.mockImplementation((_userId, date) =>
        Promise.resolve(
          date === TODAY ? record({ checkOutTime: '16:00:00' }) : null,
        ),
      );
      attendance.createCheckIn.mockResolvedValue(
        record({ attendanceId: 6, attendanceDate: '2026-03-11' }),
      );
      now = { date: '2026-03-11', time: '08:30:00' };

      const result = await service.checkIn(USER_ID);

      expect(attendance.createCheckIn).toHaveBeenCalledWith(
        USER_ID,
        '2026-03-11',
        '08:30:00',
      );
      expect(result.attendanceDate).toBe('2026-03-11');
    });
  });

  describe('checkOut', () => {
    it('answers 400 without a check-in today', async () => {
      await expectError(
        service.checkOut(USER_ID),
        BadRequestException,
        'You must check in before you check out',
      );
      expect(attendance.findOfDay).toHaveBeenCalledWith(USER_ID, TODAY);
      expect(attendance.setCheckOut).not.toHaveBeenCalled();
    });

    it("sets the clock's time and the calculated hours in one write", async () => {
      attendance.findOfDay.mockResolvedValue(record());

      const result = await service.checkOut(USER_ID);

      // 08:30:00 to 16:45:10 is 8 h 15 min 10 s, 8.25 hours.
      expect(attendance.setCheckOut).toHaveBeenCalledTimes(1);
      expect(attendance.setCheckOut).toHaveBeenCalledWith(5, '16:45:10', 8.25);
      expect(result).toEqual({
        attendanceId: 5,
        attendanceDate: TODAY,
        checkInTime: '08:30:00',
        checkOutTime: '16:45:10',
        workingHours: 8.25,
      });
    });

    it.each([
      ['08:00:00', '15:30:00', 7.5],
      ['08:00:00', '15:32:00', 7.53],
      ['09:00:00', '09:45:00', 0.75],
      ['16:00:00', '16:00:30', 0.01],
    ])(
      'calculates the hours from %s to %s as %d and returns them as a number',
      async (checkInTime, time, hours) => {
        attendance.findOfDay.mockResolvedValue(record({ checkInTime }));
        now = { date: TODAY, time };

        const result = await service.checkOut(USER_ID);

        expect(attendance.setCheckOut).toHaveBeenCalledWith(5, time, hours);
        expect(result.workingHours).toBe(hours);
        expect(typeof result.workingHours).toBe('number');
      },
    );

    it('answers 409 when today is already checked out', async () => {
      attendance.findOfDay.mockResolvedValue(
        record({ checkOutTime: '12:00:00' }),
      );

      await expectError(
        service.checkOut(USER_ID),
        ConflictException,
        'You have already checked out today',
      );
      expect(attendance.setCheckOut).not.toHaveBeenCalled();
    });

    it('answers 409 when another call wrote the check-out first', async () => {
      attendance.findOfDay.mockResolvedValue(record());
      attendance.setCheckOut.mockResolvedValue(false);

      await expectError(
        service.checkOut(USER_ID),
        ConflictException,
        'You have already checked out today',
      );
    });

    it.each(['16:45:10', '17:00:00'])(
      'answers 400 when the check-out time is not later than the check-in time %s',
      async (checkInTime) => {
        attendance.findOfDay.mockResolvedValue(record({ checkInTime }));

        await expectError(
          service.checkOut(USER_ID),
          BadRequestException,
          'The check-out time must be later than the check-in time',
        );
        expect(attendance.setCheckOut).not.toHaveBeenCalled();
      },
    );
  });

  describe('findToday', () => {
    it('returns the empty shape when there is no record today', async () => {
      expect(await service.findToday(USER_ID)).toEqual({
        attendanceDate: TODAY,
        checkInTime: null,
        checkOutTime: null,
        workingHours: null,
      });
      expect(attendance.findOfDay).toHaveBeenCalledWith(USER_ID, TODAY);
    });

    it('returns null hours before the check-out', async () => {
      attendance.findOfDay.mockResolvedValue(record());

      expect(await service.findToday(USER_ID)).toEqual({
        attendanceId: 5,
        attendanceDate: TODAY,
        checkInTime: '08:30:00',
        checkOutTime: null,
        workingHours: null,
      });
    });

    it('returns the record of today with the stored hours', async () => {
      attendance.findOfDay.mockResolvedValue(
        record({ checkOutTime: '16:00:00', workingHours: 7.5 }),
      );

      expect(await service.findToday(USER_ID)).toEqual({
        attendanceId: 5,
        attendanceDate: TODAY,
        checkInTime: '08:30:00',
        checkOutTime: '16:00:00',
        workingHours: 7.5,
      });
    });
  });

  describe('findTeam', () => {
    const row = (changes: object = {}) => ({
      userId: '3',
      firstName: 'Team',
      lastName: 'Employee',
      departmentName: 'Information Technology',
      checkInTime: null,
      checkOutTime: null,
      workingHours: null,
      ...changes,
    });
    const admin = { userId: 1, email: 'a@x.com', role: Role.HRAdmin };
    const manager = { userId: 2, email: 'm@x.com', role: Role.Manager };

    it('reads the whole company for the HR Admin on today of the server clock', async () => {
      attendance.findTeamOfDay.mockResolvedValue([row()]);

      await expect(service.findTeam(admin, {})).resolves.toEqual([
        {
          userId: 3,
          fullName: 'Team Employee',
          departmentName: 'Information Technology',
          checkInTime: null,
          checkOutTime: null,
          workingHours: null,
          status: 'not_checked_in',
        },
      ]);
      expect(attendance.findTeamOfDay).toHaveBeenCalledWith(
        null,
        TODAY,
        undefined,
      );
    });

    it('reads only the team of a Manager on the asked day, and maps each status', async () => {
      attendance.findTeamOfDay.mockResolvedValue([
        row({ checkInTime: '08:00:00' }),
        row({
          userId: 4,
          checkInTime: '08:00:00',
          checkOutTime: '16:30:00',
          workingHours: '8.50',
        }),
      ]);

      const items = await service.findTeam(manager, { date: '2026-03-09' });

      expect(attendance.findTeamOfDay).toHaveBeenCalledWith(
        2,
        '2026-03-09',
        undefined,
      );
      expect(
        items.map(({ status, workingHours }) => [status, workingHours]),
      ).toEqual([
        ['checked_in', null],
        ['checked_out', 8.5],
      ]);
    });

    it('answers 404 for an employee outside the scope', async () => {
      attendance.findTeamOfDay.mockResolvedValue([]);

      await expect(service.findTeam(manager, { userId: 9 })).rejects.toThrow(
        new NotFoundException('Employee not found'),
      );
      expect(attendance.findTeamOfDay).toHaveBeenCalledWith(2, TODAY, 9);
    });

    it('answers an empty list when nobody is in scope and no employee was asked', async () => {
      attendance.findTeamOfDay.mockResolvedValue([]);

      await expect(service.findTeam(manager, {})).resolves.toEqual([]);
    });
  });
});
