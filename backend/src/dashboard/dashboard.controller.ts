import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../common/enums/role.enum';
import { DashboardService } from './dashboard.service';
import { DashboardResponse } from './dashboard.types';

// Every role has a dashboard; its scope comes from the role in the token
// (BR-13), never from the client.
@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getDashboard(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<DashboardResponse> {
    return this.dashboardService.getDashboard(request.user);
  }
}
