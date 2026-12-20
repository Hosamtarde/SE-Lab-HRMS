import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../common/enums/role.enum';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { EmployeeResponse, EmployeesService } from './employees.service';
import { ManagerOption } from './repositories/employees.repository';

// BR-03: only the HR Admin manages employees.
@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HRAdmin)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Post()
  create(@Body() dto: CreateEmployeeDto): Promise<EmployeeResponse> {
    return this.employeesService.create(dto);
  }

  @Get('managers')
  findManagers(): Promise<ManagerOption[]> {
    return this.employeesService.findManagers();
  }
}
