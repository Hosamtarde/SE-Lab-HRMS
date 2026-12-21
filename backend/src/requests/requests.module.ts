import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AttendanceModule } from '../attendance/attendance.module';
import { LeaveRequest } from './entities/leave-request.entity';
import { LoanRequest } from './entities/loan-request.entity';
import { PermissionRequest } from './entities/permission-request.entity';
import { LeaveRequestsRepository } from './repositories/leave-requests.repository';
import { LoanRequestsRepository } from './repositories/loan-requests.repository';
import { PermissionRequestsRepository } from './repositories/permission-requests.repository';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([LeaveRequest, LoanRequest, PermissionRequest]),
    // Gives the one Clock of the application.
    AttendanceModule,
  ],
  controllers: [RequestsController],
  providers: [
    RequestsService,
    LeaveRequestsRepository,
    LoanRequestsRepository,
    PermissionRequestsRepository,
  ],
  exports: [TypeOrmModule],
})
export class RequestsModule {}
