import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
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
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { CreateLoanRequestDto } from './dto/create-loan-request.dto';
import { CreatePermissionRequestDto } from './dto/create-permission-request.dto';
import { RequestsService } from './requests.service';
import {
  DecidedRequestItem,
  LeaveRequestItem,
  LoanRequestItem,
  PendingRequestItem,
  PermissionRequestItem,
  RequestItem,
  RequestType,
} from './requests.types';

// :type of the approve and reject routes; anything else answers 400.
const RequestTypePipe = new ParseEnumPipe(RequestType, {
  exceptionFactory: () =>
    new BadRequestException('type must be one of: leave, loan, permission'),
});

// Every role submits its own requests; the review routes below need a Manager. The user comes from the token; a user,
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

  // BR-11: only a Manager or the HR Admin processes requests. The service
  // checks the team, the own request and the Pending status.
  @Get('pending')
  @Roles(Role.Manager)
  findPending(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<PendingRequestItem[]> {
    return this.requestsService.listPending(request.user);
  }

  @Patch(':type/:id/approve')
  @Roles(Role.Manager)
  approve(
    @Param('type', RequestTypePipe) type: RequestType,
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<DecidedRequestItem> {
    return this.requestsService.decide(
      request.user,
      type,
      id,
      RequestStatus.Approved,
    );
  }

  @Patch(':type/:id/reject')
  @Roles(Role.Manager)
  reject(
    @Param('type', RequestTypePipe) type: RequestType,
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<DecidedRequestItem> {
    return this.requestsService.decide(
      request.user,
      type,
      id,
      RequestStatus.Rejected,
    );
  }
}
