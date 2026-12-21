import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { LeaveRequest } from '../entities/leave-request.entity';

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
export class LeaveRequestsRepository {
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
      where: { leaveRequestId: identifiers[0].leaveRequestId },
    });
  }

  findByUser(userId: number): Promise<LeaveRequest[]> {
    return this.requests.find({
      select: LEAVE_SELECT,
      where: { userId },
      order: { createdAt: 'DESC', leaveRequestId: 'DESC' },
    });
  }
}
