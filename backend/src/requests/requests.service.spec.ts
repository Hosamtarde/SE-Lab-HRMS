import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Clock, LocalMoment } from '../attendance/clock';
import { RequestStatus } from '../common/enums/request-status.enum';
import { LeaveRequest } from './entities/leave-request.entity';
import { LoanRequest } from './entities/loan-request.entity';
import { PermissionRequest } from './entities/permission-request.entity';
import { LeaveRequestsRepository } from './repositories/leave-requests.repository';
import { LoanRequestsRepository } from './repositories/loan-requests.repository';
import { PermissionRequestsRepository } from './repositories/permission-requests.repository';
import { RequestsService } from './requests.service';
import { RequestType } from './requests.types';

const USER_ID = 12;
const TODAY = '2026-03-10';

const at = (time: string) => new Date(`2026-03-09T${time}.000Z`);

function leave(changes: Partial<LeaveRequest> = {}): LeaveRequest {
  return {
    leaveRequestId: 41,
    userId: USER_ID,
    leaveType: 'Annual',
    startDate: '2026-03-15',
    endDate: '2026-03-17',
    reason: 'Family trip',
    requestStatus: RequestStatus.Pending,
    createdAt: at('08:00:00'),
    ...changes,
  } as LeaveRequest;
}

function loan(changes: Partial<LoanRequest> = {}): LoanRequest {
  return {
    loanId: 7,
    userId: USER_ID,
    // The MySQL driver returns DECIMAL values as strings.
    loanAmount: '1500.50',
    reason: 'Car repair',
    requestStatus: RequestStatus.Pending,
    createdAt: at('09:00:00'),
    ...changes,
  } as LoanRequest;
}

function permission(changes: Partial<PermissionRequest> = {}): PermissionRequest {
  return {
    permissionId: 3,
    userId: USER_ID,
    permissionDate: TODAY,
    startTime: '10:00:00',
    endTime: '12:30:00',
    reason: 'Doctor visit',
    requestStatus: RequestStatus.Pending,
    createdAt: at('10:00:00'),
    ...changes,
  } as PermissionRequest;
}

describe('RequestsService', () => {
  let service: RequestsService;
  let now: LocalMoment;

  const leaveRequests = { create: jest.fn(), findByUser: jest.fn() };
  const loanRequests = { create: jest.fn(), findByUser: jest.fn() };
  const permissionRequests = { create: jest.fn(), findByUser: jest.fn() };
  const clock = { now: jest.fn(() => now) };

  beforeEach(async () => {
    jest.clearAllMocks();
    now = { date: TODAY, time: '11:00:00' };
    leaveRequests.create.mockResolvedValue(leave());
    loanRequests.create.mockResolvedValue(loan());
    permissionRequests.create.mockResolvedValue(permission());
    leaveRequests.findByUser.mockResolvedValue([]);
    loanRequests.findByUser.mockResolvedValue([]);
    permissionRequests.findByUser.mockResolvedValue([]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        RequestsService,
        { provide: LeaveRequestsRepository, useValue: leaveRequests },
        { provide: LoanRequestsRepository, useValue: loanRequests },
        { provide: PermissionRequestsRepository, useValue: permissionRequests },
        { provide: Clock, useValue: clock },
      ],
    }).compile();
    service = moduleRef.get(RequestsService);
  });

  async function expectBadRequest(promise: Promise<unknown>, message: string) {
    const error = await promise.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe(message);
  }

  describe('createLeave', () => {
    const dto = {
      leaveType: 'Annual',
      startDate: '2026-03-15',
      endDate: '2026-03-17',
      reason: 'Family trip',
    };

    it('creates the request for the user of the token and returns it as Pending', async () => {
      const result = await service.createLeave(USER_ID, dto);

      expect(leaveRequests.create).toHaveBeenCalledWith(USER_ID, dto);
      expect(result).toEqual({
        requestId: 41,
        type: RequestType.Leave,
        leaveType: 'Annual',
        startDate: '2026-03-15',
        endDate: '2026-03-17',
        reason: 'Family trip',
        requestStatus: RequestStatus.Pending,
        createdAt: at('08:00:00'),
      });
    });

    it('passes only the leave fields, never a status, user or approver', async () => {
      const withExtras = {
        ...dto,
        requestStatus: RequestStatus.Approved,
        userId: 99,
        approvedBy: 1,
      };

      await service.createLeave(USER_ID, withExtras);

      expect(leaveRequests.create).toHaveBeenCalledWith(USER_ID, dto);
    });

    it.each([
      ['today', TODAY, TODAY],
      ['a one-day leave', '2026-03-15', '2026-03-15'],
    ])('accepts a leave that starts %s', async (_, startDate, endDate) => {
      await service.createLeave(USER_ID, { ...dto, startDate, endDate });

      expect(leaveRequests.create).toHaveBeenCalledTimes(1);
    });

    it('answers 400 when the start date is before today', async () => {
      await expectBadRequest(
        service.createLeave(USER_ID, { ...dto, startDate: '2026-03-09' }),
        'The start date cannot be in the past',
      );
      expect(clock.now).toHaveBeenCalled();
      expect(leaveRequests.create).not.toHaveBeenCalled();
    });

    it('answers 400 when the end date is before the start date', async () => {
      await expectBadRequest(
        service.createLeave(USER_ID, { ...dto, endDate: '2026-03-14' }),
        'The end date cannot be before the start date',
      );
      expect(leaveRequests.create).not.toHaveBeenCalled();
    });
  });

  describe('createLoan', () => {
    it('creates the request for the user of the token and returns the amount as a number', async () => {
      const result = await service.createLoan(USER_ID, {
        loanAmount: 1500.5,
        reason: 'Car repair',
      });

      expect(loanRequests.create).toHaveBeenCalledWith(USER_ID, {
        loanAmount: 1500.5,
        reason: 'Car repair',
      });
      expect(result).toEqual({
        requestId: 7,
        type: RequestType.Loan,
        loanAmount: 1500.5,
        reason: 'Car repair',
        requestStatus: RequestStatus.Pending,
        createdAt: at('09:00:00'),
      });
      expect(typeof result.loanAmount).toBe('number');
    });
  });

  describe('createPermission', () => {
    const dto = {
      permissionDate: TODAY,
      startTime: '10:00',
      endTime: '12:30',
      reason: 'Doctor visit',
    };

    it('creates the request with HH:MM:SS times and returns it as Pending', async () => {
      const result = await service.createPermission(USER_ID, dto);

      expect(permissionRequests.create).toHaveBeenCalledWith(USER_ID, {
        permissionDate: TODAY,
        startTime: '10:00:00',
        endTime: '12:30:00',
        reason: 'Doctor visit',
      });
      expect(result).toEqual({
        requestId: 3,
        type: RequestType.Permission,
        permissionDate: TODAY,
        startTime: '10:00:00',
        endTime: '12:30:00',
        reason: 'Doctor visit',
        requestStatus: RequestStatus.Pending,
        createdAt: at('10:00:00'),
      });
    });

    it('keeps times that already have seconds', async () => {
      await service.createPermission(USER_ID, {
        ...dto,
        startTime: '10:00:15',
        endTime: '10:00:45',
      });

      expect(permissionRequests.create).toHaveBeenCalledWith(
        USER_ID,
        expect.objectContaining({ startTime: '10:00:15', endTime: '10:00:45' }),
      );
    });

    it('answers 400 when the date is before today', async () => {
      await expectBadRequest(
        service.createPermission(USER_ID, { ...dto, permissionDate: '2026-03-09' }),
        'The permission date cannot be in the past',
      );
      expect(permissionRequests.create).not.toHaveBeenCalled();
    });

    it.each([
      ['equal to', '10:00', '10:00'],
      ['later than', '13:00', '12:30'],
      ['equal to (with seconds)', '10:00', '10:00:00'],
    ])('answers 400 when the start time is %s the end time', async (_, startTime, endTime) => {
      await expectBadRequest(
        service.createPermission(USER_ID, { ...dto, startTime, endTime }),
        'The start time must be earlier than the end time',
      );
      expect(permissionRequests.create).not.toHaveBeenCalled();
    });
  });

  describe('findMine', () => {
    it('reads the requests of the given user only, from all three tables', async () => {
      await service.findMine(USER_ID);

      expect(leaveRequests.findByUser).toHaveBeenCalledWith(USER_ID);
      expect(loanRequests.findByUser).toHaveBeenCalledWith(USER_ID);
      expect(permissionRequests.findByUser).toHaveBeenCalledWith(USER_ID);
    });

    it('returns an empty list when the user has no requests', async () => {
      expect(await service.findMine(USER_ID)).toEqual([]);
    });

    it('merges the three types into one list, newest first', async () => {
      leaveRequests.findByUser.mockResolvedValue([
        leave({ leaveRequestId: 2, createdAt: at('12:00:00') }),
        leave({ leaveRequestId: 1, createdAt: at('08:00:00') }),
      ]);
      loanRequests.findByUser.mockResolvedValue([
        loan({ loanId: 5, createdAt: at('10:00:00') }),
      ]);
      permissionRequests.findByUser.mockResolvedValue([
        permission({ permissionId: 9, createdAt: at('13:00:00') }),
        permission({ permissionId: 8, createdAt: at('09:00:00') }),
      ]);

      const result = await service.findMine(USER_ID);

      expect(result.map(({ type, requestId }) => `${type} ${requestId}`)).toEqual([
        'permission 9',
        'leave 2',
        'loan 5',
        'permission 8',
        'leave 1',
      ]);
      expect(result.every((item) => item.requestStatus === RequestStatus.Pending)).toBe(true);
    });

    it('maps each type with its own fields', async () => {
      leaveRequests.findByUser.mockResolvedValue([leave()]);
      loanRequests.findByUser.mockResolvedValue([loan()]);
      permissionRequests.findByUser.mockResolvedValue([permission()]);

      const result = await service.findMine(USER_ID);

      expect(result).toEqual([
        expect.objectContaining({ type: 'permission', permissionDate: TODAY, startTime: '10:00:00' }),
        expect.objectContaining({ type: 'loan', loanAmount: 1500.5 }),
        expect.objectContaining({ type: 'leave', leaveType: 'Annual', endDate: '2026-03-17' }),
      ]);
    });

    it('keeps a fixed order for requests created at the same moment', async () => {
      const same = at('08:00:00');
      leaveRequests.findByUser.mockResolvedValue([leave({ createdAt: same })]);
      loanRequests.findByUser.mockResolvedValue([loan({ createdAt: same })]);
      permissionRequests.findByUser.mockResolvedValue([
        permission({ permissionId: 3, createdAt: same }),
        permission({ permissionId: 4, createdAt: same }),
      ]);

      const result = await service.findMine(USER_ID);

      expect(result.map(({ type, requestId }) => `${type} ${requestId}`)).toEqual([
        'leave 41',
        'loan 7',
        'permission 4',
        'permission 3',
      ]);
    });
  });
});
