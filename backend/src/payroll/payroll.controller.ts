import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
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
import { CreatePayslipDto } from './dto/create-payslip.dto';
import { PayslipQueryDto } from './dto/payslip-query.dto';
import {
  PayrollRunSummaryDto,
  PayslipItemDto,
} from './dto/payslip-response.dto';
import { UpdatePayslipDto } from './dto/update-payslip.dto';
import { PayrollService } from './payroll.service';
import { PayrollRunSummary, PayslipItem } from './payroll.types';

const ID_PARAM = ApiParam({
  name: 'id',
  type: 'integer',
  description: 'Id of the payslip',
});

// The HR Admin manages the payslips of every employee; every role reads its
// own payslips (BR-18).
@ApiTags('Payroll')
@ApiBearerAuth(BEARER_AUTH)
@ApiErrorResponse(401, NO_LOGIN)
@Controller('payroll')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.HRAdmin)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Post()
  @ApiOperation({
    summary: 'Issue a payslip for one employee and month (HR Admin)',
    description:
      'BR-15: amounts of zero or more with at most 2 decimals; the server ' +
      'calculates net = basicSalary + bonuses - deductions, which must not be ' +
      'negative. BR-16: one payslip per employee and month. The payslip is ' +
      'Unpaid and the employee gets a notification.',
  })
  @ApiCreatedResponse({ description: 'The new payslip', type: PayslipItemDto })
  @ApiErrorResponse(400, 'Invalid data, or a negative net salary')
  @ApiErrorResponse(403, ROLE_NOT_ALLOWED)
  @ApiErrorResponse(404, 'Employee not found or not active')
  @ApiErrorResponse(409, 'The employee already has a payslip for this month')
  create(@Body() dto: CreatePayslipDto): Promise<PayslipItem> {
    return this.payrollService.create(dto);
  }

  @Get()
  @ApiOperation({
    summary: 'List the payslips of every employee (HR Admin)',
    description:
      'Newest month first, then by employee name. Optional filters: month ' +
      'and departmentId.',
  })
  @ApiOkResponse({ description: 'The payslips', type: [PayslipItemDto] })
  @ApiErrorResponse(400, 'Invalid filter')
  @ApiErrorResponse(403, ROLE_NOT_ALLOWED)
  findAll(@Query() query: PayslipQueryDto): Promise<PayslipItem[]> {
    return this.payrollService.findAll(query);
  }

  @Get('runs')
  @ApiOperation({
    summary: 'Totals of the payslips per month, newest first (HR Admin)',
  })
  @ApiOkResponse({
    description: 'One summary per month that has payslips',
    type: [PayrollRunSummaryDto],
  })
  @ApiErrorResponse(403, ROLE_NOT_ALLOWED)
  findRuns(): Promise<PayrollRunSummary[]> {
    return this.payrollService.findRuns();
  }

  @Get('me')
  @Roles(Role.Employee)
  @ApiOperation({
    summary: 'List the own payslips, newest month first (all roles)',
  })
  @ApiOkResponse({ description: 'The own payslips', type: [PayslipItemDto] })
  findMine(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<PayslipItem[]> {
    return this.payrollService.findMine(request.user);
  }

  @Get(':id')
  @Roles(Role.Employee)
  @ID_PARAM
  @ApiOperation({
    summary: 'Get one payslip (HR Admin: any; others: only their own)',
    description:
      "BR-18: another user's payslip answers 404, so its existence is not revealed.",
  })
  @ApiOkResponse({ description: 'The payslip', type: PayslipItemDto })
  @ApiErrorResponse(400, INVALID_ID)
  @ApiErrorResponse(404, 'Payslip not found')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<PayslipItem> {
    return this.payrollService.findOne(request.user, id);
  }

  @Patch(':id')
  @ID_PARAM
  @ApiOperation({
    summary: 'Change the amounts of an Unpaid payslip (HR Admin)',
    description:
      'BR-17: a Paid payslip is locked. BR-15: the server calculates the net ' +
      'again; it must not be negative. At least one amount is needed.',
  })
  @ApiOkResponse({ description: 'The changed payslip', type: PayslipItemDto })
  @ApiErrorResponse(
    400,
    'Invalid data, no amount sent, a negative net salary, or the id is not an integer',
  )
  @ApiErrorResponse(403, ROLE_NOT_ALLOWED)
  @ApiErrorResponse(404, 'Payslip not found')
  @ApiErrorResponse(409, 'A paid payslip cannot be changed')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePayslipDto,
  ): Promise<PayslipItem> {
    return this.payrollService.update(id, dto);
  }

  @Patch(':id/pay')
  @ID_PARAM
  @ApiOperation({
    summary: 'Mark a payslip as paid (HR Admin)',
    description:
      'BR-17: only once; the payslip is then locked. The employee gets a notification.',
  })
  @ApiOkResponse({ description: 'The paid payslip', type: PayslipItemDto })
  @ApiErrorResponse(400, INVALID_ID)
  @ApiErrorResponse(403, ROLE_NOT_ALLOWED)
  @ApiErrorResponse(404, 'Payslip not found')
  @ApiErrorResponse(409, 'The payslip is already paid')
  pay(@Param('id', ParseIntPipe) id: number): Promise<PayslipItem> {
    return this.payrollService.pay(id);
  }
}
