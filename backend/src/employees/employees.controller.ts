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
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  ApiErrorResponse,
  INVALID_ID,
  NO_LOGIN,
  ROLE_NOT_ALLOWED,
} from '../common/docs/error-response';
import { Role } from '../common/enums/role.enum';
import { BEARER_AUTH } from '../swagger.setup';
import { AssignEmployeeDto } from './dto/assign-employee.dto';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import {
  EmployeeDetailsDto,
  EmployeeListItemDto,
  EmployeeResponseDto,
  ManagerOptionDto,
} from './dto/employee-response.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import {
  EmployeeDetails,
  EmployeeListItem,
  EmployeeResponse,
  EmployeesService,
} from './employees.service';
import { ManagerOption } from './repositories/employees.repository';

const EMPLOYEE_ID = ApiParam({
  name: 'id',
  type: 'integer',
  description: 'User id of the employee',
});
const EMPLOYEE_NOT_FOUND = 'Employee not found';

// BR-03: only the HR Admin manages employees.
@ApiTags('Employees')
@ApiBearerAuth(BEARER_AUTH)
@ApiErrorResponse(401, NO_LOGIN)
@ApiErrorResponse(403, ROLE_NOT_ALLOWED)
@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HRAdmin)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Post()
  @ApiOperation({
    summary: 'Create an employee with a user account and a profile (HR Admin)',
    description:
      'The account is active. The manager must be an active Manager or HR Admin.',
  })
  @ApiCreatedResponse({
    description: 'The new employee',
    type: EmployeeResponseDto,
  })
  @ApiErrorResponse(
    400,
    'Invalid data, a department that does not exist, or a manager that is not an active Manager or HR Admin',
  )
  @ApiErrorResponse(409, 'An employee with this email already exists')
  create(@Body() dto: CreateEmployeeDto): Promise<EmployeeResponse> {
    return this.employeesService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List every employee, active and inactive, by name (HR Admin)',
  })
  @ApiOkResponse({ description: 'Every employee', type: [EmployeeListItemDto] })
  findAll(): Promise<EmployeeListItem[]> {
    return this.employeesService.findAll();
  }

  // Declared before ":id" so that "managers" is not read as an id.
  @Get('managers')
  @ApiOperation({
    summary:
      'List the active Managers and HR Admins who can lead a team (HR Admin)',
  })
  @ApiOkResponse({
    description: 'The possible managers',
    type: [ManagerOptionDto],
  })
  findManagers(): Promise<ManagerOption[]> {
    return this.employeesService.findManagers();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one employee (HR Admin)' })
  @EMPLOYEE_ID
  @ApiOkResponse({ description: 'The employee', type: EmployeeDetailsDto })
  @ApiErrorResponse(400, INVALID_ID)
  @ApiErrorResponse(404, EMPLOYEE_NOT_FOUND)
  findOne(@Param('id', ParseIntPipe) id: number): Promise<EmployeeDetails> {
    return this.employeesService.findOne(id);
  }

  // BR-04: sets the status to inactive; no body, nothing is deleted.
  @Patch(':id/deactivate')
  @ApiOperation({
    summary: 'Deactivate an employee; nothing is deleted (HR Admin)',
    description:
      'BR-04: only the status changes. The employee can no longer log in and ' +
      'their tokens stop working. The HR Admin cannot deactivate themselves.',
  })
  @EMPLOYEE_ID
  @ApiOkResponse({
    description: 'The deactivated employee',
    type: EmployeeDetailsDto,
  })
  @ApiErrorResponse(400, `${INVALID_ID}, or it is the own account`)
  @ApiErrorResponse(404, EMPLOYEE_NOT_FOUND)
  @ApiErrorResponse(409, 'Employee is already deactivated')
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<EmployeeDetails> {
    return this.employeesService.deactivate(id, request.user);
  }

  // BR-05: sets the department and the manager, both required.
  @Patch(':id/assignment')
  @ApiOperation({
    summary: 'Set the department and the manager of an employee (HR Admin)',
    description:
      'BR-05: both are required. The manager must be an active Manager or HR ' +
      'Admin and cannot be the employee (only an HR Admin may manage themselves).',
  })
  @EMPLOYEE_ID
  @ApiOkResponse({
    description: 'The updated employee',
    type: EmployeeDetailsDto,
  })
  @ApiErrorResponse(
    400,
    `Invalid data or ${INVALID_ID.toLowerCase()}, a department that does not exist, or a manager that is not allowed`,
  )
  @ApiErrorResponse(404, EMPLOYEE_NOT_FOUND)
  assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignEmployeeDto,
  ): Promise<EmployeeDetails> {
    return this.employeesService.assign(id, dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Update the personal data, role, position or hire date of an employee (HR Admin)',
    description:
      'Only the fields that are sent change; at least one is required. The ' +
      'HR Admin cannot change their own role.',
  })
  @EMPLOYEE_ID
  @ApiOkResponse({
    description: 'The updated employee',
    type: EmployeeDetailsDto,
  })
  @ApiErrorResponse(
    400,
    `Invalid data or ${INVALID_ID.toLowerCase()}, no field sent, or a change of the own role`,
  )
  @ApiErrorResponse(404, EMPLOYEE_NOT_FOUND)
  @ApiErrorResponse(409, 'An employee with this email already exists')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEmployeeDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<EmployeeDetails> {
    return this.employeesService.update(id, dto, request.user);
  }
}
