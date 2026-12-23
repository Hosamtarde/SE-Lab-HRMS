import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { LeaveRequest } from '../entities/leave-request.entity';
import { LoanRequest } from '../entities/loan-request.entity';
import { PermissionRequest } from '../entities/permission-request.entity';
import { LeaveRequestsRepository } from './leave-requests.repository';
import { LoanRequestsRepository } from './loan-requests.repository';
import { PermissionRequestsRepository } from './permission-requests.repository';
import {
  findPendingRequests,
  findRequestForReview,
  updateStatusIfPending,
} from './review-queries';

// The project repositories are typed by entity; the fakes stand in for each.
type AnyRepository = Repository<LeaveRequest> &
  Repository<LoanRequest> &
  Repository<PermissionRequest>;

// A query builder that records every call and resolves the terminal call
// with the given result.
function fakeQueryBuilder(result: unknown) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  const chain = [
    'innerJoin',
    'leftJoin',
    'addSelect',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
    'update',
    'set',
  ];
  for (const name of chain) {
    builder[name] = (...args: unknown[]) => {
      calls.push([name, args]);
      return builder;
    };
  }
  for (const name of ['getMany', 'getRawAndEntities', 'execute']) {
    builder[name] = () => Promise.resolve(result);
  }
  const names = () => calls.map(([name]) => name);
  return { builder, calls, names };
}

function fakeRepository(result: unknown) {
  const query = fakeQueryBuilder(result);
  const repository = {
    createQueryBuilder: jest.fn(() => query.builder),
    insert: jest.fn(),
    findOneOrFail: jest.fn(),
    find: jest.fn(),
  };
  return {
    query,
    repository: repository as unknown as AnyRepository,
    mock: repository,
  };
}

describe('review queries', () => {
  describe('findPendingRequests', () => {
    it('lists Pending requests of every employee but the reviewer when there is no manager filter', async () => {
      const { query, repository } = fakeRepository([]);

      await findPendingRequests(repository, 'loan_id', 1, null);

      expect(query.calls).toContainEqual([
        'where',
        [
          'request.request_status = :pending',
          { pending: RequestStatus.Pending },
        ],
      ]);
      expect(query.calls).toContainEqual([
        'andWhere',
        ['request.user_id <> :reviewerId', { reviewerId: 1 }],
      ]);
      expect(query.calls).toContainEqual([
        'addOrderBy',
        ['request.loan_id', 'DESC'],
      ]);
      expect(query.calls.some(([, args]) => args[0] === EmployeeProfile)).toBe(
        false,
      );
    });

    it("keeps only the manager's team when a manager id is given (BR-11)", async () => {
      const { query, repository } = fakeRepository([]);

      await findPendingRequests(repository, 'leave_request_id', 5, 5);

      expect(query.calls).toContainEqual([
        'innerJoin',
        [EmployeeProfile, 'profile', 'profile.user_id = request.user_id'],
      ]);
      expect(query.calls).toContainEqual([
        'andWhere',
        ['profile.manager_id = :managerId', { managerId: 5 }],
      ]);
    });
  });

  describe('findRequestForReview', () => {
    it('returns null for an unknown id', async () => {
      const { repository } = fakeRepository({ entities: [], raw: [] });

      await expect(
        findRequestForReview(repository, 'loan_id', 99),
      ).resolves.toBeNull();
    });

    it('returns the request with the manager id as a number', async () => {
      const request = { loanId: 7, userId: 12 };
      // The driver may return the joined column as a string.
      const { repository } = fakeRepository({
        entities: [request],
        raw: [{ managerId: '5' }],
      });

      await expect(
        findRequestForReview(repository, 'loan_id', 7),
      ).resolves.toEqual({
        request,
        managerId: 5,
      });
    });

    it('keeps a missing profile as a null manager', async () => {
      const request = { loanId: 7, userId: 12 };
      const { repository } = fakeRepository({
        entities: [request],
        raw: [{ managerId: null }],
      });

      await expect(
        findRequestForReview(repository, 'loan_id', 7),
      ).resolves.toEqual({
        request,
        managerId: null,
      });
    });
  });

  describe('updateStatusIfPending', () => {
    it('changes the status only while it is still Pending', async () => {
      const { query, repository } = fakeRepository({ affected: 1 });

      await expect(
        updateStatusIfPending(
          repository,
          'permission_id',
          3,
          RequestStatus.Approved,
          5,
        ),
      ).resolves.toBe(true);

      expect(query.calls).toContainEqual([
        'set',
        [{ requestStatus: RequestStatus.Approved, approvedBy: 5 }],
      ]);
      expect(query.calls).toContainEqual([
        'where',
        ['permission_id = :id', { id: 3 }],
      ]);
      expect(query.calls).toContainEqual([
        'andWhere',
        ['request_status = :pending', { pending: RequestStatus.Pending }],
      ]);
    });

    it('returns false when another reviewer was first', async () => {
      const { repository } = fakeRepository({ affected: 0 });

      await expect(
        updateStatusIfPending(
          repository,
          'permission_id',
          3,
          RequestStatus.Rejected,
          5,
        ),
      ).resolves.toBe(false);
    });
  });
});

describe('request repositories (BR-10)', () => {
  it('saves a leave request as Pending with no approver', async () => {
    const { repository, mock } = fakeRepository(null);
    mock.insert.mockResolvedValue({ identifiers: [{ leaveRequestId: 41 }] });
    const leave = new LeaveRequestsRepository(repository);

    await leave.create(12, {
      leaveType: 'Annual',
      startDate: '2026-03-15',
      endDate: '2026-03-17',
      reason: 'Trip',
    });

    expect(mock.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 12,
        requestStatus: RequestStatus.Pending,
        approvedBy: null,
      }),
    );
    expect(mock.findOneOrFail).toHaveBeenCalledWith(
      expect.objectContaining({ where: { leaveRequestId: 41 } }),
    );
  });

  it.each<[number, string]>([
    [1500.5, '1500.50'],
    [0.1, '0.10'],
    [99999999.99, '99999999.99'],
  ])(
    'writes the loan amount %d as the exact DECIMAL text %s',
    async (amount, text) => {
      const { repository, mock } = fakeRepository(null);
      mock.insert.mockResolvedValue({ identifiers: [{ loanId: 7 }] });

      await new LoanRequestsRepository(repository).create(12, {
        loanAmount: amount,
        reason: 'Car repair',
      });

      expect(mock.insert).toHaveBeenCalledWith({
        userId: 12,
        loanAmount: text,
        reason: 'Car repair',
        requestStatus: RequestStatus.Pending,
        approvedBy: null,
      });
    },
  );

  it('saves a permission request as Pending with no approver', async () => {
    const { repository, mock } = fakeRepository(null);
    mock.insert.mockResolvedValue({ identifiers: [{ permissionId: 3 }] });

    await new PermissionRequestsRepository(repository).create(12, {
      permissionDate: '2026-03-10',
      startTime: '10:00:00',
      endTime: '12:00:00',
      reason: 'Doctor',
    });

    expect(mock.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        requestStatus: RequestStatus.Pending,
        approvedBy: null,
      }),
    );
    expect(mock.findOneOrFail).toHaveBeenCalledWith(
      expect.objectContaining({ where: { permissionId: 3 } }),
    );
  });

  it.each<
    [
      string,
      (repository: AnyRepository) => { findByUser(id: number): unknown },
      object,
    ]
  >([
    [
      'leave',
      (r) => new LeaveRequestsRepository(r),
      { createdAt: 'DESC', leaveRequestId: 'DESC' },
    ],
    [
      'loan',
      (r) => new LoanRequestsRepository(r),
      { createdAt: 'DESC', loanId: 'DESC' },
    ],
    [
      'permission',
      (r) => new PermissionRequestsRepository(r),
      { createdAt: 'DESC', permissionId: 'DESC' },
    ],
  ])('lists the own %s requests newest first', async (_, build, order) => {
    const { repository, mock } = fakeRepository(null);
    mock.find.mockResolvedValue([]);

    await build(repository).findByUser(12);

    expect(mock.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 12 }, order }),
    );
  });

  it.each<
    [
      string,
      (
        repository: AnyRepository,
      ) =>
        | LeaveRequestsRepository
        | LoanRequestsRepository
        | PermissionRequestsRepository,
      string,
    ]
  >([
    ['leave', (r) => new LeaveRequestsRepository(r), 'leave_request_id'],
    ['loan', (r) => new LoanRequestsRepository(r), 'loan_id'],
    ['permission', (r) => new PermissionRequestsRepository(r), 'permission_id'],
  ])(
    'uses the %s id column in the review queries',
    async (_, build, column) => {
      const pending = fakeRepository([]);
      await build(pending.repository).findPending(5, 5);
      expect(pending.query.calls).toContainEqual([
        'addOrderBy',
        [`request.${column}`, 'DESC'],
      ]);

      const review = fakeRepository({ entities: [], raw: [] });
      await build(review.repository).findForReview(7);
      expect(review.query.calls).toContainEqual([
        'where',
        [`request.${column} = :id`, { id: 7 }],
      ]);

      const update = fakeRepository({ affected: 1 });
      await build(update.repository).updateStatusIfPending(
        7,
        RequestStatus.Approved,
        5,
      );
      expect(update.query.calls).toContainEqual([
        'where',
        [`${column} = :id`, { id: 7 }],
      ]);
    },
  );
});
