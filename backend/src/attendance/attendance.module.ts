import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../employees/entities/user.entity';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { Clock } from './clock';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { AttendanceRepository } from './repositories/attendance.repository';

@Module({
  imports: [TypeOrmModule.forFeature([AttendanceRecord, User])],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceRepository, Clock],
  exports: [TypeOrmModule, Clock],
})
export class AttendanceModule {}
