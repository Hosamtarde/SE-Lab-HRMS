import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { LeaveRequest } from '../entities/leave-request.entity';
import { Decision, ReviewableRequests, ReviewTarget } from '../requests.types';
import {
  findPendingRequests,
  findRequestForReview,
  updateStatusIfPending,
} from './review-queries';

export interface NewLeaveRequest {
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}

const LEAVE_SELECT = {
  leaveRequestId: true,
  userId: true,
  leaveType: true,
  startDate: true,
  endDate: true,
  reason: true,
  requestStatus: true,
  createdAt: true,
};

@Injectable()
export class LeaveRequestsRepository implements ReviewableRequests<LeaveRequest> {
  constructor(
    @InjectRepository(LeaveRequest)
    private readonly requests: Repository<LeaveRequest>,
  ) {}

  // BR-10: always saved as Pending, with no approver.
  async create(userId: number, values: NewLeaveRequest): Promise<LeaveRequest> {
    const { identifiers } = await this.requests.insert({
      ...values,
      userId,
      requestStatus: RequestStatus.Pending,
      approvedBy: null,
    });
    return this.requests.findOneOrFail({
      select: LEAVE_SELECT,
      where: { leaveRequestId: identifiers[0].leaveRequestId as number },
    });
  }

  findByUser(userId: number): Promise<LeaveRequest[]> {
    return this.requests.find({
      select: LEAVE_SELECT,
      where: { userId },
      order: { createdAt: 'DESC', leaveRequestId: 'DESC' },
    });
  }

  // The Pending requests with the name of their employee, newest first. A
  // managerId keeps only that manager's team; null keeps every employee.
  findPending(
    reviewerId: number,
    managerId: number | null,
  ): Promise<LeaveRequest[]> {
    return findPendingRequests(
      this.requests,
      'leave_request_id',
      reviewerId,
      managerId,
    );
  }

  findForReview(id: number): Promise<ReviewTarget<LeaveRequest> | null> {
    return findRequestForReview(this.requests, 'leave_request_id', id);
  }

  updateStatusIfPending(
    id: number,
    status: Decision,
    approvedBy: number,
  ): Promise<boolean> {
    return updateStatusIfPending(
      this.requests,
      'leave_request_id',
      id,
      status,
      approvedBy,
    );
  }
}
