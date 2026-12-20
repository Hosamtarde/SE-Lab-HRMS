import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeaveRequest } from './entities/leave-request.entity';
import { LoanRequest } from './entities/loan-request.entity';
import { PermissionRequest } from './entities/permission-request.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([LeaveRequest, LoanRequest, PermissionRequest]),
  ],
  exports: [TypeOrmModule],
})
export class RequestsModule {}
