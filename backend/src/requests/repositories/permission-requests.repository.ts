import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { PermissionRequest } from '../entities/permission-request.entity';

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
export class PermissionRequestsRepository {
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
      where: { permissionId: identifiers[0].permissionId },
    });
  }

  findByUser(userId: number): Promise<PermissionRequest[]> {
    return this.requests.find({
      select: PERMISSION_SELECT,
      where: { userId },
      order: { createdAt: 'DESC', permissionId: 'DESC' },
    });
  }
}
