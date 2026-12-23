import {
  applyDecorators,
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
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExtraModels,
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
  NO_LOGIN,
  ROLE_NOT_ALLOWED,
} from '../common/docs/error-response';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { BEARER_AUTH } from '../swagger.setup';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { CreateLoanRequestDto } from './dto/create-loan-request.dto';
import { CreatePermissionRequestDto } from './dto/create-permission-request.dto';
import {
  DECIDED_REQUEST_ITEM_SCHEMA,
  LeaveRequestItemDto,
  LoanRequestItemDto,
  PENDING_REQUEST_ITEM_SCHEMA,
  PermissionRequestItemDto,
  REQUEST_ITEM_SCHEMA,
  REQUEST_RESPONSE_MODELS,
} from './dto/request-response.dto';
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

// The parameters and the answers shared by approve and reject (BR-11).
const REVIEW_DESCRIPTION =
  'BR-11: a Manager processes only the requests of the employees they ' +
  'manage, the HR Admin those of every employee; nobody processes their own ' +
  'request, and only a Pending request can be processed. The employee gets a ' +
  'notification.';
const ApiReview = () =>
  applyDecorators(
    ApiParam({
      name: 'type',
      enum: RequestType,
      description: 'Type of the request',
    }),
    ApiParam({
      name: 'id',
      type: 'integer',
      description: 'Id of the request in its type',
    }),
    ApiOkResponse({
      description: 'The request with its new status and the reviewer',
      schema: DECIDED_REQUEST_ITEM_SCHEMA,
    }),
    ApiErrorResponse(400, 'Unknown type, or the id is not an integer'),
    ApiErrorResponse(403, `${ROLE_NOT_ALLOWED}, or it is the own request`),
    ApiErrorResponse(
      404,
      'Request not found, or not of an employee of the team',
    ),
    ApiErrorResponse(409, 'This request has already been processed'),
  );

// Every role submits its own requests; the review routes below need a Manager. The user comes from the token; a user,
// status or approver in the body is stripped by the validation pipe.
@ApiTags('Requests')
@ApiBearerAuth(BEARER_AUTH)
@ApiExtraModels(...REQUEST_RESPONSE_MODELS)
@ApiErrorResponse(401, NO_LOGIN)
@Controller('requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Post('leave')
  @ApiOperation({
    summary: 'Submit an own leave request (all roles)',
    description: 'The status is Pending (BR-10).',
  })
  @ApiCreatedResponse({
    description: 'The new request',
    type: LeaveRequestItemDto,
  })
  @ApiErrorResponse(
    400,
    'Invalid data, a start date in the past, or an end date before the start date',
  )
  createLeave(
    @Body() dto: CreateLeaveRequestDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<LeaveRequestItem> {
    return this.requestsService.createLeave(request.user.userId, dto);
  }

  @Post('loan')
  @ApiOperation({
    summary: 'Submit an own loan request (all roles)',
    description: 'The status is Pending (BR-10).',
  })
  @ApiCreatedResponse({
    description: 'The new request',
    type: LoanRequestItemDto,
  })
  @ApiErrorResponse(400, 'Invalid data')
  createLoan(
    @Body() dto: CreateLoanRequestDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<LoanRequestItem> {
    return this.requestsService.createLoan(request.user.userId, dto);
  }

  @Post('permission')
  @ApiOperation({
    summary: 'Submit an own permission request (all roles)',
    description: 'The status is Pending (BR-10).',
  })
  @ApiCreatedResponse({
    description: 'The new request',
    type: PermissionRequestItemDto,
  })
  @ApiErrorResponse(
    400,
    'Invalid data, a date in the past, or a start time that is not earlier than the end time',
  )
  createPermission(
    @Body() dto: CreatePermissionRequestDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<PermissionRequestItem> {
    return this.requestsService.createPermission(request.user.userId, dto);
  }

  @Get('mine')
  @ApiOperation({
    summary:
      'List the own requests of all three types, newest first (all roles)',
  })
  @ApiOkResponse({
    description: 'The own requests',
    schema: { type: 'array', items: REQUEST_ITEM_SCHEMA },
  })
  findMine(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<RequestItem[]> {
    return this.requestsService.findMine(request.user.userId);
  }

  // BR-11: only a Manager or the HR Admin processes requests. The service
  // checks the team, the own request and the Pending status.
  @Get('pending')
  @Roles(Role.Manager)
  @ApiOperation({
    summary:
      'List the Pending requests the user may process (Manager, HR Admin)',
    description:
      'BR-11: a Manager sees the requests of the employees they manage, the HR ' +
      'Admin those of every employee. The own requests are never listed.',
  })
  @ApiOkResponse({
    description: 'The Pending requests, newest first',
    schema: { type: 'array', items: PENDING_REQUEST_ITEM_SCHEMA },
  })
  @ApiErrorResponse(403, ROLE_NOT_ALLOWED)
  findPending(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<PendingRequestItem[]> {
    return this.requestsService.listPending(request.user);
  }

  @Patch(':type/:id/approve')
  @Roles(Role.Manager)
  @ApiOperation({
    summary: 'Approve a Pending request of the team (Manager, HR Admin)',
    description: REVIEW_DESCRIPTION,
  })
  @ApiReview()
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
  @ApiOperation({
    summary: 'Reject a Pending request of the team (Manager, HR Admin)',
    description: REVIEW_DESCRIPTION,
  })
  @ApiReview()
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
