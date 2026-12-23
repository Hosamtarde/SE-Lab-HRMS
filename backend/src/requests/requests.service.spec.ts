import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { Clock, LocalMoment } from '../attendance/clock';
import { AuthenticatedUser } from '../auth/auth.types';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import {
  REQUEST_DECIDED,
  RequestDecidedEvent,
} from '../common/events/request-decided.event';
import { LeaveRequest } from './entities/leave-request.entity';
import { LoanRequest } from './entities/loan-request.entity';
import { PermissionRequest } from './entities/permission-request.entity';
import { LeaveRequestsRepository } from './repositories/leave-requests.repository';
import { LoanRequestsRepository } from './repositories/loan-requests.repository';
import { PermissionRequestsRepository } from './repositories/permission-requests.repository';
import { RequestsService } from './requests.service';
import { RequestType } from './requests.types';

const USER_ID = 12;
const MANAGER_ID = 5;
const OTHER_MANAGER_ID = 6;
const ADMIN_ID = 1;

const MANAGER: AuthenticatedUser = { userId: MANAGER_ID, role: Role.Manager };
const ADMIN: AuthenticatedUser = { userId: ADMIN_ID, role: Role.HRAdmin };

// The employee of a request, as findPending reads it.
const OWNER = { userId: USER_ID, firstName: 'Sara', lastName: 'Ahmad' };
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

function permission(
  changes: Partial<PermissionRequest> = {},
): PermissionRequest {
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

  const repositoryMock = () => ({
    create: jest.fn(),
    findByUser: jest.fn(),
    findPending: jest.fn(),
    findForReview: jest.fn(),
    updateStatusIfPending: jest.fn(),
  });
  const leaveRequests = repositoryMock();
  const loanRequests = repositoryMock();
  const permissionRequests = repositoryMock();
  const clock = { now: jest.fn(() => now) };
  const events = { emitAsync: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    now = { date: TODAY, time: '11:00:00' };
    events.emitAsync.mockResolvedValue([]);
    leaveRequests.create.mockResolvedValue(leave());
    loanRequests.create.mockResolvedValue(loan());
    permissionRequests.create.mockResolvedValue(permission());
    leaveRequests.findByUser.mockResolvedValue([]);
    loanRequests.findByUser.mockResolvedValue([]);
    permissionRequests.findByUser.mockResolvedValue([]);
    for (const repository of [
      leaveRequests,
      loanRequests,
      permissionRequests,
    ]) {
      repository.findPending.mockResolvedValue([]);
      repository.updateStatusIfPending.mockResolvedValue(true);
    }

    const moduleRef = await Test.createTestingModule({
      providers: [
        RequestsService,
        { provide: LeaveRequestsRepository, useValue: leaveRequests },
        { provide: LoanRequestsRepository, useValue: loanRequests },
        { provide: PermissionRequestsRepository, useValue: permissionRequests },
        { provide: Clock, useValue: clock },
        { provide: EventEmitter2, useValue: events },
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
        service.createPermission(USER_ID, {
          ...dto,
          permissionDate: '2026-03-09',
        }),
        'The permission date cannot be in the past',
      );
      expect(permissionRequests.create).not.toHaveBeenCalled();
    });

    it.each([
      ['equal to', '10:00', '10:00'],
      ['later than', '13:00', '12:30'],
      ['equal to (with seconds)', '10:00', '10:00:00'],
    ])(
      'answers 400 when the start time is %s the end time',
      async (_, startTime, endTime) => {
        await expectBadRequest(
          service.createPermission(USER_ID, { ...dto, startTime, endTime }),
          'The start time must be earlier than the end time',
        );
        expect(permissionRequests.create).not.toHaveBeenCalled();
      },
    );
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

      expect(
        result.map(({ type, requestId }) => `${type} ${requestId}`),
      ).toEqual([
        'permission 9',
        'leave 2',
        'loan 5',
        'permission 8',
        'leave 1',
      ]);
      expect(
        result.every((item) => item.requestStatus === RequestStatus.Pending),
      ).toBe(true);
    });

    it('maps each type with its own fields', async () => {
      leaveRequests.findByUser.mockResolvedValue([leave()]);
      loanRequests.findByUser.mockResolvedValue([loan()]);
      permissionRequests.findByUser.mockResolvedValue([permission()]);

      const result = await service.findMine(USER_ID);

      expect(result).toEqual([
        expect.objectContaining({
          type: 'permission',
          permissionDate: TODAY,
          startTime: '10:00:00',
        }),
        expect.objectContaining({ type: 'loan', loanAmount: 1500.5 }),
        expect.objectContaining({
          type: 'leave',
          leaveType: 'Annual',
          endDate: '2026-03-17',
        }),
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

      expect(
        result.map(({ type, requestId }) => `${type} ${requestId}`),
      ).toEqual(['leave 41', 'loan 7', 'permission 4', 'permission 3']);
    });
  });

  describe('listPending', () => {
    const withOwner = <T>(request: T) => ({ ...request, user: OWNER });

    it("reads only the Manager's team and never the Manager's own requests", async () => {
      await service.listPending(MANAGER);

      for (const repository of [
        leaveRequests,
        loanRequests,
        permissionRequests,
      ]) {
        expect(repository.findPending).toHaveBeenCalledWith(
          MANAGER_ID,
          MANAGER_ID,
        );
      }
    });

    it('reads the requests of every employee for the HR Admin', async () => {
      await service.listPending(ADMIN);

      for (const repository of [
        leaveRequests,
        loanRequests,
        permissionRequests,
      ]) {
        expect(repository.findPending).toHaveBeenCalledWith(ADMIN_ID, null);
      }
    });

    it('returns an empty list when nothing is Pending', async () => {
      expect(await service.listPending(MANAGER)).toEqual([]);
    });

    it('merges the three types into one list, newest first, with the details of each type', async () => {
      leaveRequests.findPending.mockResolvedValue([
        withOwner(leave({ createdAt: at('08:00:00') })),
      ]);
      loanRequests.findPending.mockResolvedValue([
        withOwner(loan({ createdAt: at('12:00:00') })),
      ]);
      permissionRequests.findPending.mockResolvedValue([
        withOwner(permission({ createdAt: at('10:00:00') })),
      ]);

      const result = await service.listPending(ADMIN);

      expect(result).toEqual([
        {
          type: RequestType.Loan,
          id: 7,
          employeeId: USER_ID,
          employeeName: 'Sara Ahmad',
          createdAt: at('12:00:00'),
          details: { loanAmount: 1500.5, reason: 'Car repair' },
        },
        {
          type: RequestType.Permission,
          id: 3,
          employeeId: USER_ID,
          employeeName: 'Sara Ahmad',
          createdAt: at('10:00:00'),
          details: {
            permissionDate: TODAY,
            startTime: '10:00:00',
            endTime: '12:30:00',
            reason: 'Doctor visit',
          },
        },
        {
          type: RequestType.Leave,
          id: 41,
          employeeId: USER_ID,
          employeeName: 'Sara Ahmad',
          createdAt: at('08:00:00'),
          details: {
            leaveType: 'Annual',
            startDate: '2026-03-15',
            endDate: '2026-03-17',
            reason: 'Family trip',
          },
        },
      ]);
    });
  });

  describe('decide', () => {
    const cases = [
      {
        type: RequestType.Leave,
        repository: leaveRequests,
        request: () => leave(),
        id: 41,
      },
      {
        type: RequestType.Loan,
        repository: loanRequests,
        request: () => loan(),
        id: 7,
      },
      {
        type: RequestType.Permission,
        repository: permissionRequests,
        request: () => permission(),
        id: 3,
      },
    ];

    async function expectError(
      promise: Promise<unknown>,
      type: new (...args: never[]) => Error,
      message: string,
    ) {
      const error = await promise.catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(type);
      expect((error as Error).message).toBe(message);
    }

    describe.each(cases)(
      'a $type request',
      ({ type, repository, request, id }) => {
        const review = (managerId: number | null, changes: object = {}) =>
          repository.findForReview.mockResolvedValue({
            request: { ...request(), ...changes },
            managerId,
          });

        it.each([
          ['approves', RequestStatus.Approved],
          ['rejects', RequestStatus.Rejected],
        ] as const)(
          '%s a Pending request of the team and records the approver',
          async (_, decision) => {
            review(MANAGER_ID);

            const result = await service.decide(MANAGER, type, id, decision);

            expect(repository.findForReview).toHaveBeenCalledWith(id);
            expect(repository.updateStatusIfPending).toHaveBeenCalledWith(
              id,
              decision,
              MANAGER_ID,
            );
            expect(result).toEqual(
              expect.objectContaining({
                requestId: id,
                type,
                requestStatus: decision,
                approvedBy: MANAGER_ID,
              }),
            );
          },
        );

        it('lets the HR Admin process a request of any team', async () => {
          review(OTHER_MANAGER_ID);

          const result = await service.decide(
            ADMIN,
            type,
            id,
            RequestStatus.Approved,
          );

          expect(repository.updateStatusIfPending).toHaveBeenCalledWith(
            id,
            RequestStatus.Approved,
            ADMIN_ID,
          );
          expect(result).toEqual(
            expect.objectContaining({
              requestStatus: RequestStatus.Approved,
              approvedBy: ADMIN_ID,
            }),
          );
        });

        it('answers 404 to a Manager for a request of another team', async () => {
          review(OTHER_MANAGER_ID);

          await expectError(
            service.decide(MANAGER, type, id, RequestStatus.Approved),
            NotFoundException,
            'Request not found',
          );
          expect(repository.updateStatusIfPending).not.toHaveBeenCalled();
          expect(events.emitAsync).not.toHaveBeenCalled();
        });

        it('answers 404 for an unknown id', async () => {
          repository.findForReview.mockResolvedValue(null);

          await expectError(
            service.decide(ADMIN, type, 999, RequestStatus.Rejected),
            NotFoundException,
            'Request not found',
          );
          expect(repository.updateStatusIfPending).not.toHaveBeenCalled();
          expect(events.emitAsync).not.toHaveBeenCalled();
        });

        it.each([
          ['a Manager', MANAGER],
          ['the HR Admin', ADMIN],
        ])(
          'answers 403 when %s processes his or her own request',
          async (_, user) => {
            review(user.userId, { userId: user.userId });

            await expectError(
              service.decide(user, type, id, RequestStatus.Approved),
              ForbiddenException,
              'You cannot process your own request',
            );
            expect(repository.updateStatusIfPending).not.toHaveBeenCalled();
            expect(events.emitAsync).not.toHaveBeenCalled();
          },
        );

        it.each([RequestStatus.Approved, RequestStatus.Rejected])(
          'answers 409 for a request that is already %s',
          async (status) => {
            review(MANAGER_ID, { requestStatus: status });

            await expectError(
              service.decide(MANAGER, type, id, RequestStatus.Rejected),
              ConflictException,
              'This request has already been processed',
            );
            expect(repository.updateStatusIfPending).not.toHaveBeenCalled();
            expect(events.emitAsync).not.toHaveBeenCalled();
          },
        );

        it('answers 409 when the conditional update changes no row', async () => {
          review(MANAGER_ID);
          repository.updateStatusIfPending.mockResolvedValue(false);

          await expectError(
            service.decide(MANAGER, type, id, RequestStatus.Approved),
            ConflictException,
            'This request has already been processed',
          );
          expect(events.emitAsync).not.toHaveBeenCalled();
        });

        it.each([
          ['approval', RequestStatus.Approved],
          ['rejection', RequestStatus.Rejected],
        ] as const)(
          'publishes one request decided event after the %s is saved',
          async (_, decision) => {
            review(MANAGER_ID);
            repository.updateStatusIfPending.mockImplementation(() => {
              expect(events.emitAsync).not.toHaveBeenCalled();
              return Promise.resolve(true);
            });

            await service.decide(MANAGER, type, id, decision);

            expect(events.emitAsync).toHaveBeenCalledTimes(1);
            expect(events.emitAsync).toHaveBeenCalledWith(
              REQUEST_DECIDED,
              new RequestDecidedEvent(type, id, USER_ID, decision, MANAGER_ID),
            );
          },
        );

        it('names the HR Admin as the one who decided', async () => {
          review(OTHER_MANAGER_ID);

          await service.decide(ADMIN, type, id, RequestStatus.Rejected);

          expect(events.emitAsync).toHaveBeenCalledWith(
            REQUEST_DECIDED,
            new RequestDecidedEvent(
              type,
              id,
              USER_ID,
              RequestStatus.Rejected,
              ADMIN_ID,
            ),
          );
        });
      },
    );

    it('uses only the repository of the given type', async () => {
      loanRequests.findForReview.mockResolvedValue({
        request: loan(),
        managerId: MANAGER_ID,
      });

      await service.decide(
        MANAGER,
        RequestType.Loan,
        7,
        RequestStatus.Approved,
      );

      expect(leaveRequests.findForReview).not.toHaveBeenCalled();
      expect(permissionRequests.findForReview).not.toHaveBeenCalled();
      expect(leaveRequests.updateStatusIfPending).not.toHaveBeenCalled();
      expect(permissionRequests.updateStatusIfPending).not.toHaveBeenCalled();
    });
  });
});
