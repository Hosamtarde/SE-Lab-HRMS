import { BadRequestException, Injectable } from '@nestjs/common';
import { Clock } from '../attendance/clock';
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
  LeaveRequestItem,
  LoanRequestItem,
  PermissionRequestItem,
  RequestItem,
  RequestType,
} from './requests.types';

const START_DATE_IN_PAST = 'The start date cannot be in the past';
const END_BEFORE_START = 'The end date cannot be before the start date';
const PERMISSION_DATE_IN_PAST = 'The permission date cannot be in the past';
const START_NOT_BEFORE_END = 'The start time must be earlier than the end time';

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
}
