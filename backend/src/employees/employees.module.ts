import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DepartmentsController } from './departments.controller';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { Department } from './entities/department.entity';
import { EmployeeProfile } from './entities/employee-profile.entity';
import { User } from './entities/user.entity';
import { DepartmentsRepository } from './repositories/departments.repository';
import { EmployeesRepository } from './repositories/employees.repository';

@Module({
  imports: [TypeOrmModule.forFeature([User, Department, EmployeeProfile])],
  controllers: [EmployeesController, DepartmentsController],
  providers: [EmployeesService, EmployeesRepository, DepartmentsRepository],
  exports: [TypeOrmModule],
})
export class EmployeesModule {}
