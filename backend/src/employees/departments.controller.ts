import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../common/enums/role.enum';
import { EmployeesService } from './employees.service';
import { Department } from './entities/department.entity';

@Controller('departments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HRAdmin)
export class DepartmentsController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  findAll(): Promise<Department[]> {
    return this.employeesService.findDepartments();
  }
}
