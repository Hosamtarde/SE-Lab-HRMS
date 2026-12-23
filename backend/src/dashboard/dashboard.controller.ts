import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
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
import { ApiErrorResponse, NO_LOGIN } from '../common/docs/error-response';
import { Role } from '../common/enums/role.enum';
import { BEARER_AUTH } from '../swagger.setup';
import { DashboardService } from './dashboard.service';
import { DashboardResponse } from './dashboard.types';
import {
  EmployeeDashboardDto,
  TeamDashboardDto,
} from './dto/dashboard-response.dto';

// Every role has a dashboard; its scope comes from the role in the token
// (BR-13), never from the client.
@ApiTags('Dashboard')
@ApiBearerAuth(BEARER_AUTH)
@ApiExtraModels(EmployeeDashboardDto, TeamDashboardDto)
@ApiErrorResponse(401, NO_LOGIN)
@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({
    summary: 'Get the dashboard of the user, scoped by role (all roles)',
    description:
      'BR-13: an Employee gets the own attendance today and the own requests ' +
      'per status (scope self); a Manager gets the attendance today and the ' +
      'Pending requests of their team (scope team); the HR Admin gets them for ' +
      'every active employee (scope company).',
  })
  @ApiOkResponse({
    description: 'The dashboard of the role',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(EmployeeDashboardDto) },
        { $ref: getSchemaPath(TeamDashboardDto) },
      ],
    },
  })
  getDashboard(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<DashboardResponse> {
    return this.dashboardService.getDashboard(request.user);
  }
}
