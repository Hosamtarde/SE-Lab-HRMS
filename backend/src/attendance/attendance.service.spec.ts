import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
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
    ...changes,
  } as AttendanceRecord;
}

describe('AttendanceService', () => {
  let service: AttendanceService;
  let now: LocalMoment;

  const attendance = {
    createCheckIn: jest.fn(),
    findLatestOfDay: jest.fn(),
    findLatestOpenOfDay: jest.fn(),
    setCheckOut: jest.fn(),
  };
  const clock = { now: jest.fn(() => now) };

  beforeEach(async () => {
    jest.clearAllMocks();
    now = { date: TODAY, time: '16:45:10' };
    attendance.findLatestOfDay.mockResolvedValue(null);
    attendance.findLatestOpenOfDay.mockResolvedValue(null);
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

  async function expectBadRequest(promise: Promise<unknown>, message: string) {
    const error = await promise.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).message).toBe(message);
  }

  describe('checkIn', () => {
    it("creates the record with the clock's date and time", async () => {
      now = { date: TODAY, time: '08:30:00' };
      attendance.createCheckIn.mockResolvedValue(record());

      const result = await service.checkIn(USER_ID);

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
      });
    });
  });

  describe('checkOut', () => {
    it('answers 400 without a check-in today', async () => {
      await expectBadRequest(
        service.checkOut(USER_ID),
        'You must check in before you check out',
      );
      expect(attendance.findLatestOpenOfDay).toHaveBeenCalledWith(USER_ID, TODAY);
      expect(attendance.setCheckOut).not.toHaveBeenCalled();
    });

    it("sets the clock's time on the open record of today", async () => {
      attendance.findLatestOpenOfDay.mockResolvedValue(record());

      const result = await service.checkOut(USER_ID);

      expect(attendance.setCheckOut).toHaveBeenCalledWith(5, '16:45:10');
      expect(result).toEqual({
        attendanceId: 5,
        attendanceDate: TODAY,
        checkInTime: '08:30:00',
        checkOutTime: '16:45:10',
      });
    });

    it('answers 400 when today is already checked out', async () => {
      attendance.findLatestOfDay.mockResolvedValue(
        record({ checkOutTime: '12:00:00' }),
      );

      await expectBadRequest(
        service.checkOut(USER_ID),
        'You have already checked out today',
      );
      expect(attendance.setCheckOut).not.toHaveBeenCalled();
    });

    it('answers 400 when another call wrote the check-out first', async () => {
      attendance.findLatestOpenOfDay.mockResolvedValue(record());
      attendance.setCheckOut.mockResolvedValue(false);

      await expectBadRequest(
        service.checkOut(USER_ID),
        'You have already checked out today',
      );
    });

    it.each(['16:45:10', '17:00:00'])(
      'answers 400 when the check-out time is not later than the check-in time %s',
      async (checkInTime) => {
        attendance.findLatestOpenOfDay.mockResolvedValue(record({ checkInTime }));

        await expectBadRequest(
          service.checkOut(USER_ID),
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
      });
      expect(attendance.findLatestOfDay).toHaveBeenCalledWith(USER_ID, TODAY);
    });

    it('returns the latest record of today', async () => {
      attendance.findLatestOfDay.mockResolvedValue(
        record({ checkOutTime: '16:00:00' }),
      );

      expect(await service.findToday(USER_ID)).toEqual({
        attendanceId: 5,
        attendanceDate: TODAY,
        checkInTime: '08:30:00',
        checkOutTime: '16:00:00',
      });
    });
  });
});
