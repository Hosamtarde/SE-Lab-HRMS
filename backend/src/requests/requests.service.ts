import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Clock } from '../attendance/clock';
import { AuthenticatedUser } from '../auth/auth.types';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import {
  REQUEST_DECIDED,
  RequestDecidedEvent,
} from '../common/events/request-decided.event';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { CreateLoanRequestDto } from './dto/create-loan-request.dto';
import { CreatePermissionRequestDto } from './dto/create-permission-request.dto';
import { LeaveRequest } from './entities/leave-request.entity';
import { LoanRequest } from './entities/loan-request.entity';
import { PermissionRequest } from './entities/permission-request.entity';
import { LeaveRequestsRepository } from './repositories/leave-requests.repository';
import { LoanRequestsRepository } from './repositories/loan-requests.repository';
import { PermissionRequestsRepository } from './repositories/permission-requests.repository';
import {
  DecidedRequestItem,
  Decision,
  LeaveRequestItem,
  LoanRequestItem,
  PendingLeaveItem,
  PendingLoanItem,
  PendingPermissionItem,
  PendingRequestItem,
  PermissionRequestItem,
  RequestItem,
  RequestType,
  ReviewableRequests,
} from './requests.types';

const START_DATE_IN_PAST = 'The start date cannot be in the past';
const END_BEFORE_START = 'The end date cannot be before the start date';
const PERMISSION_DATE_IN_PAST = 'The permission date cannot be in the past';
const START_NOT_BEFORE_END = 'The start time must be earlier than the end time';
const REQUEST_NOT_FOUND = 'Request not found';
const OWN_REQUEST = 'You cannot process your own request';
const ALREADY_PROCESSED = 'This request has already been processed';

// HH:MM from a time field is stored as HH:MM:SS.
const withSeconds = (time: string) => (time.length === 5 ? `${time}:00` : time);

function toLeaveItem(request: LeaveRequest): LeaveRequestItem {
  return {
    requestId: request.leaveRequestId,
    type: RequestType.Leave,
    leaveType: request.leaveType,
    startDate: request.startDate,
    endDate: request.endDate,
    reason: request.reason,
    requestStatus: request.requestStatus,
    createdAt: request.createdAt,
  };
}

function toLoanItem(request: LoanRequest): LoanRequestItem {
  return {
    requestId: request.loanId,
    type: RequestType.Loan,
    loanAmount: Number(request.loanAmount),
    reason: request.reason,
    requestStatus: request.requestStatus,
    createdAt: request.createdAt,
  };
}

function toPermissionItem(request: PermissionRequest): PermissionRequestItem {
  return {
    requestId: request.permissionId,
    type: RequestType.Permission,
    permissionDate: request.permissionDate,
    startTime: request.startTime,
    endTime: request.endTime,
    reason: request.reason,
    requestStatus: request.requestStatus,
    createdAt: request.createdAt,
  };
}

// Newest first. Requests created at the same moment keep a fixed order.
function newestFirst(a: RequestItem, b: RequestItem): number {
  return (
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
    a.type.localeCompare(b.type) ||
    b.requestId - a.requestId
  );
}

// The employee of a request, read with it by findPending.
const employeeNameOf = (request: {
  user: { firstName: string; lastName: string };
}) => `${request.user.firstName} ${request.user.lastName}`;

function toPendingLeaveItem(request: LeaveRequest): PendingLeaveItem {
  return {
    type: RequestType.Leave,
    id: request.leaveRequestId,
    employeeId: request.userId,
    employeeName: employeeNameOf(request),
    createdAt: request.createdAt,
    details: {
      leaveType: request.leaveType,
      startDate: request.startDate,
      endDate: request.endDate,
      reason: request.reason,
    },
  };
}

function toPendingLoanItem(request: LoanRequest): PendingLoanItem {
  return {
    type: RequestType.Loan,
    id: request.loanId,
    employeeId: request.userId,
    employeeName: employeeNameOf(request),
    createdAt: request.createdAt,
    details: { loanAmount: Number(request.loanAmount), reason: request.reason },
  };
}

function toPendingPermissionItem(
  request: PermissionRequest,
): PendingPermissionItem {
  return {
    type: RequestType.Permission,
    id: request.permissionId,
    employeeId: request.userId,
    employeeName: employeeNameOf(request),
    createdAt: request.createdAt,
    details: {
      permissionDate: request.permissionDate,
      startTime: request.startTime,
      endTime: request.endTime,
      reason: request.reason,
    },
  };
}

// Newest first, with the same fixed order as newestFirst.
function pendingNewestFirst(
  a: PendingRequestItem,
  b: PendingRequestItem,
): number {
  return (
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
    a.type.localeCompare(b.type) ||
    b.id - a.id
  );
}

// BR-11: the HR Admin reviews every employee, a Manager only the employees
// he or she manages. null means no team filter.
const teamManagerOf = (user: AuthenticatedUser): number | null =>
  user.role === Role.HRAdmin ? null : user.userId;

interface ReviewedRequest {
  userId: number;
  requestStatus: RequestStatus;
}

// A saved decision with the employee who submitted the request.
interface AppliedDecision {
  item: DecidedRequestItem;
  employeeId: number;
}

// The user always comes from the token. The status is always Pending (BR-10)
// and is set by the repositories, never by the client. "Today" comes from the
// server clock.
@Injectable()
export class RequestsService {
  constructor(
    private readonly leaveRequests: LeaveRequestsRepository,
    private readonly loanRequests: LoanRequestsRepository,
    private readonly permissionRequests: PermissionRequestsRepository,
    private readonly clock: Clock,
    private readonly events: EventEmitter2,
  ) {}

  async createLeave(
    userId: number,
    dto: CreateLeaveRequestDto,
  ): Promise<LeaveRequestItem> {
    // YYYY-MM-DD strings compare correctly as text.
    if (dto.startDate < this.clock.now().date) {
      throw new BadRequestException(START_DATE_IN_PAST);
    }
    if (dto.endDate < dto.startDate) {
      throw new BadRequestException(END_BEFORE_START);
    }
    const request = await this.leaveRequests.create(userId, {
      leaveType: dto.leaveType,
      startDate: dto.startDate,
      endDate: dto.endDate,
      reason: dto.reason,
    });
    return toLeaveItem(request);
  }

  async createLoan(
    userId: number,
    dto: CreateLoanRequestDto,
  ): Promise<LoanRequestItem> {
    const request = await this.loanRequests.create(userId, {
      loanAmount: dto.loanAmount,
      reason: dto.reason,
    });
    return toLoanItem(request);
  }

  async createPermission(
    userId: number,
    dto: CreatePermissionRequestDto,
  ): Promise<PermissionRequestItem> {
    if (dto.permissionDate < this.clock.now().date) {
      throw new BadRequestException(PERMISSION_DATE_IN_PAST);
    }
    const startTime = withSeconds(dto.startTime);
    const endTime = withSeconds(dto.endTime);
    // HH:MM:SS strings compare correctly as text.
    if (startTime >= endTime) {
      throw new BadRequestException(START_NOT_BEFORE_END);
    }
    const request = await this.permissionRequests.create(userId, {
      permissionDate: dto.permissionDate,
      startTime,
      endTime,
      reason: dto.reason,
    });
    return toPermissionItem(request);
  }

  // The own requests of all three types in one list, newest first.
  async findMine(userId: number): Promise<RequestItem[]> {
    const [leave, loan, permission] = await Promise.all([
      this.leaveRequests.findByUser(userId),
      this.loanRequests.findByUser(userId),
      this.permissionRequests.findByUser(userId),
    ]);
    return [
      ...leave.map(toLeaveItem),
      ...loan.map(toLoanItem),
      ...permission.map(toPermissionItem),
    ].sort(newestFirst);
  }

  // BR-11: the Pending requests the user may process, of all three types in
  // one list, newest first. The user's own requests are never listed.
  async listPending(user: AuthenticatedUser): Promise<PendingRequestItem[]> {
    const managerId = teamManagerOf(user);
    const [leave, loan, permission] = await Promise.all([
      this.leaveRequests.findPending(user.userId, managerId),
      this.loanRequests.findPending(user.userId, managerId),
      this.permissionRequests.findPending(user.userId, managerId),
    ]);
    return [
      ...leave.map(toPendingLeaveItem),
      ...loan.map(toPendingLoanItem),
      ...permission.map(toPendingPermissionItem),
    ].sort(pendingNewestFirst);
  }

  // BR-11: approves or rejects one Pending request and records who did it.
  // Observer pattern: this service is the publisher. Only a saved decision
  // publishes RequestDecidedEvent; a 404, 403 or 409 publishes nothing. The
  // service does not know who listens to the event.
  async decide(
    user: AuthenticatedUser,
    type: RequestType,
    id: number,
    decision: Decision,
  ): Promise<DecidedRequestItem> {
    const { item, employeeId } = await this.applyDecisionOfType(
      user,
      type,
      id,
      decision,
    );
    await this.events.emitAsync(
      REQUEST_DECIDED,
      new RequestDecidedEvent(type, id, employeeId, decision, user.userId),
    );
    return item;
  }

  private applyDecisionOfType(
    user: AuthenticatedUser,
    type: RequestType,
    id: number,
    decision: Decision,
  ): Promise<AppliedDecision> {
    switch (type) {
      case RequestType.Leave:
        return this.applyDecision(
          this.leaveRequests,
          toLeaveItem,
          user,
          id,
          decision,
        );
      case RequestType.Loan:
        return this.applyDecision(
          this.loanRequests,
          toLoanItem,
          user,
          id,
          decision,
        );
      case RequestType.Permission:
        return this.applyDecision(
          this.permissionRequests,
          toPermissionItem,
          user,
          id,
          decision,
        );
    }
  }

  // The checks run in this order: unknown id (404), own request (403),
  // request outside a Manager's team (404, so its existence is not revealed),
  // request no longer Pending (409). The status is then changed by one
  // conditional update, which answers 409 when another reviewer was first.
  private async applyDecision<T extends ReviewedRequest>(
    requests: ReviewableRequests<T>,
    toItem: (request: T) => RequestItem,
    user: AuthenticatedUser,
    id: number,
    decision: Decision,
  ): Promise<AppliedDecision> {
    const target = await requests.findForReview(id);
    if (!target) {
      throw new NotFoundException(REQUEST_NOT_FOUND);
    }
    if (target.request.userId === user.userId) {
      throw new ForbiddenException(OWN_REQUEST);
    }
    const managerId = teamManagerOf(user);
    if (managerId !== null && target.managerId !== managerId) {
      throw new NotFoundException(REQUEST_NOT_FOUND);
    }
    if (target.request.requestStatus !== RequestStatus.Pending) {
      throw new ConflictException(ALREADY_PROCESSED);
    }
    const updated = await requests.updateStatusIfPending(
      id,
      decision,
      user.userId,
    );
    if (!updated) {
      throw new ConflictException(ALREADY_PROCESSED);
    }
    return {
      item: {
        ...toItem({ ...target.request, requestStatus: decision }),
        approvedBy: user.userId,
      },
      employeeId: target.request.userId,
    };
  }
}
