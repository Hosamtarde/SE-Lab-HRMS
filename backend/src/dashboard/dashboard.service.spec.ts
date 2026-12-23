import { Test } from '@nestjs/testing';
import { Clock, LocalMoment } from '../attendance/clock';
import { Role } from '../common/enums/role.enum';
import { attendanceStatusOf, DashboardService } from './dashboard.service';
import { AttendanceStatus } from './dashboard.types';
import { DashboardRepository } from './repositories/dashboard.repository';

const TODAY = '2026-03-10';
const EMPLOYEE = { userId: 12, role: Role.Employee };
const MANAGER = { userId: 2, role: Role.Manager };
const ADMIN = { userId: 1, role: Role.HRAdmin };

describe('DashboardService', () => {
  let service: DashboardService;
  let now: LocalMoment;

  const dashboard = {
    findOwnAttendance: jest.fn(),
    countOwnRequestsByStatus: jest.fn(),
    countAttendance: jest.fn(),
    countPending: jest.fn(),
  };
  const clock = { now: jest.fn(() => now) };

  beforeEach(async () => {
    jest.clearAllMocks();
    now = { date: TODAY, time: '10:00:00' };
    dashboard.findOwnAttendance.mockResolvedValue(null);
    dashboard.countOwnRequestsByStatus.mockResolvedValue({
      pending: 0,
      approved: 0,
      rejected: 0,
    });
    dashboard.countAttendance.mockResolvedValue({
      totalEmployees: 0,
      checkedIn: 0,
      checkedOut: 0,
    });
    dashboard.countPending.mockResolvedValue({
      leave: 0,
      loan: 0,
      permission: 0,
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: DashboardRepository, useValue: dashboard },
        { provide: Clock, useValue: clock },
      ],
    }).compile();
    service = moduleRef.get(DashboardService);
  });

  describe('attendanceStatusOf', () => {
    it.each([
      ['no record', AttendanceStatus.NotCheckedIn, null],
      [
        'a record without times',
        AttendanceStatus.NotCheckedIn,
        { checkInTime: null, checkOutTime: null, workingHours: null },
      ],
      [
        'a check-in only',
        AttendanceStatus.CheckedIn,
        { checkInTime: '08:30:00', checkOutTime: null, workingHours: null },
      ],
      [
        'a check-in and a check-out',
        AttendanceStatus.CheckedOut,
        {
          checkInTime: '08:30:00',
          checkOutTime: '16:00:00',
          workingHours: 7.5,
        },
      ],
    ])('gives %s the status %s', (_, status, record) => {
      expect(attendanceStatusOf(record)).toBe(status);
    });
  });

  describe('Employee', () => {
    it('builds the own dashboard when not checked in today', async () => {
      dashboard.countOwnRequestsByStatus.mockResolvedValue({
        pending: 2,
        approved: 1,
        rejected: 3,
      });

      expect(await service.getDashboard(EMPLOYEE)).toEqual({
        role: Role.Employee,
        scope: 'self',
        attendance: {
          status: AttendanceStatus.NotCheckedIn,
          checkInTime: null,
          checkOutTime: null,
          workingHours: null,
        },
        requests: { pending: 2, approved: 1, rejected: 3 },
      });
      expect(dashboard.findOwnAttendance).toHaveBeenCalledWith(12, TODAY);
      expect(dashboard.countOwnRequestsByStatus).toHaveBeenCalledWith(12);
      expect(dashboard.countAttendance).not.toHaveBeenCalled();
      expect(dashboard.countPending).not.toHaveBeenCalled();
    });

    it('shows the check-in time and no hours while checked in', async () => {
      dashboard.findOwnAttendance.mockResolvedValue({
        checkInTime: '08:30:00',
        checkOutTime: null,
        workingHours: null,
      });

      const result = await service.getDashboard(EMPLOYEE);

      expect(result.attendance).toEqual({
        status: AttendanceStatus.CheckedIn,
        checkInTime: '08:30:00',
        checkOutTime: null,
        workingHours: null,
      });
    });

    it('shows both times and the stored hours after the check-out', async () => {
      dashboard.findOwnAttendance.mockResolvedValue({
        checkInTime: '08:00:00',
        checkOutTime: '15:32:00',
        workingHours: 7.53,
      });

      const result = await service.getDashboard(EMPLOYEE);

      expect(result.attendance).toEqual({
        status: AttendanceStatus.CheckedOut,
        checkInTime: '08:00:00',
        checkOutTime: '15:32:00',
        workingHours: 7.53,
      });
    });

    it('reads the day from the clock', async () => {
      now = { date: '2026-03-11', time: '00:00:01' };

      await service.getDashboard(EMPLOYEE);

      expect(clock.now).toHaveBeenCalled();
      expect(dashboard.findOwnAttendance).toHaveBeenCalledWith(
        12,
        '2026-03-11',
      );
    });
  });

  describe.each([
    ['Manager', MANAGER, 'team', 2],
    ['HR Admin', ADMIN, 'company', null],
  ] as const)('%s', (_, user, scope, managerId) => {
    it(`builds the ${scope} dashboard`, async () => {
      dashboard.countAttendance.mockResolvedValue({
        totalEmployees: 10,
        checkedIn: 4,
        checkedOut: 3,
      });
      dashboard.countPending.mockResolvedValue({
        leave: 2,
        loan: 1,
        permission: 4,
      });

      expect(await service.getDashboard(user)).toEqual({
        role: user.role,
        scope,
        attendance: {
          totalEmployees: 10,
          checkedIn: 4,
          checkedOut: 3,
          notCheckedIn: 3,
        },
        requests: { pending: { total: 7, leave: 2, loan: 1, permission: 4 } },
      });
      expect(dashboard.findOwnAttendance).not.toHaveBeenCalled();
      expect(dashboard.countOwnRequestsByStatus).not.toHaveBeenCalled();
    });

    it(`counts the ${scope} scope on the day of the clock`, async () => {
      now = { date: '2026-03-11', time: '07:00:00' };

      await service.getDashboard(user);

      expect(dashboard.countAttendance).toHaveBeenCalledWith(
        managerId,
        '2026-03-11',
      );
      expect(dashboard.countPending).toHaveBeenCalledWith(managerId);
    });

    it.each([
      [{ totalEmployees: 0, checkedIn: 0, checkedOut: 0 }, 0],
      [{ totalEmployees: 5, checkedIn: 0, checkedOut: 0 }, 5],
      [{ totalEmployees: 5, checkedIn: 5, checkedOut: 0 }, 0],
      [{ totalEmployees: 5, checkedIn: 2, checkedOut: 3 }, 0],
      [{ totalEmployees: 6, checkedIn: 1, checkedOut: 2 }, 3],
    ])('gives %j %d not checked in', async (counts, notCheckedIn) => {
      dashboard.countAttendance.mockResolvedValue(counts);

      const result = await service.getDashboard(user);

      expect(result.attendance).toEqual({ ...counts, notCheckedIn });
    });
  });
});
