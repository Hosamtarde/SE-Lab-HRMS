import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../common/enums/role.enum';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { CreateLoanRequestDto } from './dto/create-loan-request.dto';
import { CreatePermissionRequestDto } from './dto/create-permission-request.dto';
import { RequestsService } from './requests.service';
import {
  LeaveRequestItem,
  LoanRequestItem,
  PermissionRequestItem,
  RequestItem,
} from './requests.types';

// Every role submits its own requests. The user comes from the token; a user,
// status or approver in the body is stripped by the validation pipe.
@Controller('requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Post('leave')
  createLeave(
    @Body() dto: CreateLeaveRequestDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<LeaveRequestItem> {
    return this.requestsService.createLeave(request.user.userId, dto);
  }

  @Post('loan')
  createLoan(
    @Body() dto: CreateLoanRequestDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<LoanRequestItem> {
    return this.requestsService.createLoan(request.user.userId, dto);
  }

  @Post('permission')
  createPermission(
    @Body() dto: CreatePermissionRequestDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<PermissionRequestItem> {
    return this.requestsService.createPermission(request.user.userId, dto);
  }

  @Get('mine')
  findMine(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<RequestItem[]> {
    return this.requestsService.findMine(request.user.userId);
  }
}
