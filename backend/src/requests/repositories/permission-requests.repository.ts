import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { PermissionRequest } from '../entities/permission-request.entity';
import { Decision, ReviewableRequests, ReviewTarget } from '../requests.types';
import {
  findPendingRequests,
  findRequestForReview,
  updateStatusIfPending,
} from './review-queries';

export interface NewPermissionRequest {
  permissionDate: string;
  // HH:MM:SS
  startTime: string;
  endTime: string;
  reason: string;
}

const PERMISSION_SELECT = {
  permissionId: true,
  userId: true,
  permissionDate: true,
  startTime: true,
  endTime: true,
  reason: true,
  requestStatus: true,
  createdAt: true,
};

@Injectable()
export class PermissionRequestsRepository implements ReviewableRequests<PermissionRequest> {
  constructor(
    @InjectRepository(PermissionRequest)
    private readonly requests: Repository<PermissionRequest>,
  ) {}

  // BR-10: always saved as Pending, with no approver.
  async create(
    userId: number,
    values: NewPermissionRequest,
  ): Promise<PermissionRequest> {
    const { identifiers } = await this.requests.insert({
      ...values,
      userId,
      requestStatus: RequestStatus.Pending,
      approvedBy: null,
    });
    return this.requests.findOneOrFail({
      select: PERMISSION_SELECT,
      where: { permissionId: identifiers[0].permissionId as number },
    });
  }

  findByUser(userId: number): Promise<PermissionRequest[]> {
    return this.requests.find({
      select: PERMISSION_SELECT,
      where: { userId },
      order: { createdAt: 'DESC', permissionId: 'DESC' },
    });
  }

  // The Pending requests with the name of their employee, newest first. A
  // managerId keeps only that manager's team; null keeps every employee.
  findPending(
    reviewerId: number,
    managerId: number | null,
  ): Promise<PermissionRequest[]> {
    return findPendingRequests(
      this.requests,
      'permission_id',
      reviewerId,
      managerId,
    );
  }

  findForReview(id: number): Promise<ReviewTarget<PermissionRequest> | null> {
    return findRequestForReview(this.requests, 'permission_id', id);
  }

  updateStatusIfPending(
    id: number,
    status: Decision,
    approvedBy: number,
  ): Promise<boolean> {
    return updateStatusIfPending(
      this.requests,
      'permission_id',
      id,
      status,
      approvedBy,
    );
  }
}
