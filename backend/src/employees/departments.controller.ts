import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  ApiErrorResponse,
  NO_LOGIN,
  ROLE_NOT_ALLOWED,
} from '../common/docs/error-response';
import { Role } from '../common/enums/role.enum';
import { BEARER_AUTH } from '../swagger.setup';
import { EmployeesService } from './employees.service';
import { Department } from './entities/department.entity';

@ApiTags('Departments')
@ApiBearerAuth(BEARER_AUTH)
@ApiErrorResponse(401, NO_LOGIN)
@ApiErrorResponse(403, ROLE_NOT_ALLOWED)
@Controller('departments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HRAdmin)
export class DepartmentsController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @ApiOperation({
    summary: 'List the departments (HR Admin)',
    description: 'Departments are created only by the seed data.',
  })
  @ApiOkResponse({ description: 'Every department', type: [Department] })
  findAll(): Promise<Department[]> {
    return this.employeesService.findDepartments();
  }
}
