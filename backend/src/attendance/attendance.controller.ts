import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  getSchemaPath,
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
import { Role } from '../common/enums/role.enum';
import { BEARER_AUTH } from '../swagger.setup';
import { AttendanceService } from './attendance.service';
import {
  AttendanceRecordResponse,
  AttendanceToday,
  TeamAttendanceItem,
} from './attendance.types';
import {
  AttendanceRecordDto,
  NoAttendanceTodayDto,
  TeamAttendanceItemDto,
} from './dto/attendance-response.dto';
import { TeamAttendanceQueryDto } from './dto/team-attendance-query.dto';

// Every role records its own attendance; GET /api/attendance needs a Manager. The routes read no body: the user
// comes from the token, the time from the server, and the working hours are
// calculated by the server on check-out, so a client can never send them.
@ApiTags('Attendance')
@ApiBearerAuth(BEARER_AUTH)
@ApiExtraModels(AttendanceRecordDto, NoAttendanceTodayDto)
@ApiErrorResponse(401, NO_LOGIN)
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Post('check-in')
  @ApiOperation({
    summary: 'Check in for today at the server time (all roles)',
    description: 'BR-06: one check-in per user and day. No body.',
  })
  @ApiCreatedResponse({
    description: 'The new record of today',
    type: AttendanceRecordDto,
  })
  @ApiErrorResponse(409, 'You have already checked in today')
  checkIn(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<AttendanceRecordResponse> {
    return this.attendanceService.checkIn(request.user.userId);
  }

  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check out for today at the server time (all roles)',
    description:
      'BR-07: only after a check-in today and later than its time. BR-08: the ' +
      'working hours are calculated by the server. BR-06: one check-out per day. No body.',
  })
  @ApiOkResponse({
    description: 'The record of today with the working hours',
    type: AttendanceRecordDto,
  })
  @ApiErrorResponse(
    400,
    'No check-in today, or the check-out time is not later than the check-in time',
  )
  @ApiErrorResponse(409, 'You have already checked out today')
  checkOut(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<AttendanceRecordResponse> {
    return this.attendanceService.checkOut(request.user.userId);
  }

  @Get('today')
  @ApiOperation({
    summary: 'Get the own attendance record of today (all roles)',
  })
  @ApiOkResponse({
    description:
      'The record of today, or only the date and nulls when there is none',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(AttendanceRecordDto) },
        { $ref: getSchemaPath(NoAttendanceTodayDto) },
      ],
    },
  })
  findToday(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<AttendanceToday> {
    return this.attendanceService.findToday(request.user.userId);
  }

  @Get()
  @Roles(Role.Manager)
  @ApiOperation({
    summary:
      "List the attendance of the employees in the user's scope on one day (Manager, HR Admin)",
    description:
      'BR-14: the HR Admin sees every active employee, a Manager the employees ' +
      'they manage. One item per employee, also without a record that day, ' +
      'ordered by name. date defaults to today (server clock).',
  })
  @ApiOkResponse({
    description: 'The employees with their attendance of the day',
    type: [TeamAttendanceItemDto],
  })
  @ApiErrorResponse(400, 'Invalid date or userId')
  @ApiErrorResponse(403, ROLE_NOT_ALLOWED)
  @ApiErrorResponse(404, 'Employee not found, or not in the team')
  findTeam(
    @Query() query: TeamAttendanceQueryDto,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<TeamAttendanceItem[]> {
    return this.attendanceService.findTeam(request.user, query);
  }
}
