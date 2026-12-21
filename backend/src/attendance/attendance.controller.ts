import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../common/enums/role.enum';
import { AttendanceService } from './attendance.service';
import {
  AttendanceRecordResponse,
  AttendanceToday,
} from './attendance.types';

// Every role records its own attendance. The routes read no body: the user
// comes from the token, the time from the server, and the working hours are
// calculated by the server on check-out, so a client can never send them.
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Post('check-in')
  checkIn(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<AttendanceRecordResponse> {
    return this.attendanceService.checkIn(request.user.userId);
  }

  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  checkOut(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<AttendanceRecordResponse> {
    return this.attendanceService.checkOut(request.user.userId);
  }

  @Get('today')
  findToday(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<AttendanceToday> {
    return this.attendanceService.findToday(request.user.userId);
  }
}
