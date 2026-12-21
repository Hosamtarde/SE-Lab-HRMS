import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../common/enums/role.enum';
import { AssignEmployeeDto } from './dto/assign-employee.dto';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import {
  EmployeeDetails,
  EmployeeListItem,
  EmployeeResponse,
  EmployeesService,
} from './employees.service';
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

  @Get()
  findAll(): Promise<EmployeeListItem[]> {
    return this.employeesService.findAll();
  }

  // Declared before ":id" so that "managers" is not read as an id.
  @Get('managers')
  findManagers(): Promise<ManagerOption[]> {
    return this.employeesService.findManagers();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<EmployeeDetails> {
    return this.employeesService.findOne(id);
  }

  // BR-04: sets the status to inactive; no body, nothing is deleted.
  @Patch(':id/deactivate')
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<EmployeeDetails> {
    return this.employeesService.deactivate(id, request.user);
  }

  // BR-05: sets the department and the manager, both required.
  @Patch(':id/assignment')
  assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignEmployeeDto,
  ): Promise<EmployeeDetails> {
    return this.employeesService.assign(id, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEmployeeDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<EmployeeDetails> {
    return this.employeesService.update(id, dto, request.user);
  }
}
