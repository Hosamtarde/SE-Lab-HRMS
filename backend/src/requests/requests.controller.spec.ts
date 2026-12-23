import {
  BadRequestException,
  PipeTransform,
  ValidationPipe,
} from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { AuthenticatedUser } from '../auth/auth.types';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';
import { RequestType } from './requests.types';

const MANAGER: AuthenticatedUser = { userId: 5, role: Role.Manager };
const EMPLOYEE: AuthenticatedUser = { userId: 12, role: Role.Employee };

// The pipes Nest runs on the first route parameter (:type) of a handler.
function typePipeOf(handler: 'approve' | 'reject'): PipeTransform {
  const args = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    RequestsController,
    handler,
  ) as Record<string, { index: number; data: string; pipes: PipeTransform[] }>;
  const typeArg = Object.values(args).find((arg) => arg.data === 'type');
  return typeArg!.pipes[0];
}

describe('RequestsController', () => {
  const service = {
    createLeave: jest.fn(),
    createLoan: jest.fn(),
    createPermission: jest.fn(),
    findMine: jest.fn(),
    listPending: jest.fn(),
    decide: jest.fn(),
  };
  const controller = new RequestsController(
    service as unknown as RequestsService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('approve sends the Approved decision with the user of the token', async () => {
    await controller.approve(RequestType.Loan, 7, { user: MANAGER });

    expect(service.decide).toHaveBeenCalledWith(
      MANAGER,
      RequestType.Loan,
      7,
      RequestStatus.Approved,
    );
  });

  it('reject sends the Rejected decision with the user of the token', async () => {
    await controller.reject(RequestType.Leave, 41, { user: MANAGER });

    expect(service.decide).toHaveBeenCalledWith(
      MANAGER,
      RequestType.Leave,
      41,
      RequestStatus.Rejected,
    );
  });

  it('submits and lists requests for the user of the token only', async () => {
    const body = { loanAmount: 100, reason: 'Books' };

    await controller.createLoan(body, { user: EMPLOYEE });
    await controller.findMine({ user: EMPLOYEE });
    await controller.findPending({ user: MANAGER });

    expect(service.createLoan).toHaveBeenCalledWith(12, body);
    expect(service.findMine).toHaveBeenCalledWith(12);
    expect(service.listPending).toHaveBeenCalledWith(MANAGER);
  });

  describe.each(['approve', 'reject'] as const)(
    'the :type of %s',
    (handler) => {
      const pipe = typePipeOf(handler);
      const meta = { type: 'param' as const, data: 'type' };

      it.each(Object.values(RequestType))('accepts %s', async (type) => {
        await expect(pipe.transform(type, meta)).resolves.toBe(type);
      });

      it.each(['salary', 'Leave', ''])('answers 400 for "%s"', async (type) => {
        const error = await Promise.resolve<unknown>(
          pipe.transform(type, meta),
        ).catch((e: unknown) => e);

        expect(error).toBeInstanceOf(BadRequestException);
        expect((error as Error).message).toBe(
          'type must be one of: leave, loan, permission',
        );
      });
    },
  );

  it('strips a user, a status or an approver sent in the body', async () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    const { CreateLeaveRequestDto } =
      await import('./dto/create-leave-request.dto');

    const dto: unknown = await pipe.transform(
      {
        leaveType: 'Annual',
        startDate: '2026-03-15',
        endDate: '2026-03-17',
        reason: 'Trip',
        userId: 1,
        requestStatus: RequestStatus.Approved,
        approvedBy: 1,
      },
      { type: 'body', metatype: CreateLeaveRequestDto },
    );

    expect(dto).toEqual({
      leaveType: 'Annual',
      startDate: '2026-03-15',
      endDate: '2026-03-17',
      reason: 'Trip',
    });
  });
});
