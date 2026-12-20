import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Department } from './entities/department.entity';
import { EmployeeProfile } from './entities/employee-profile.entity';
import { User } from './entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, Department, EmployeeProfile])],
  exports: [TypeOrmModule],
})
export class EmployeesModule {}
