import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../common/enums/role.enum';
import { NotificationsService } from './notifications.service';
import { NotificationItem, UnreadCount } from './notifications.types';

// Every role reads its own notifications. The user comes from the token, so a
// user never reaches the notifications of another user. Notifications are
// created only by the system (RequestDecidedListener), never through the API.
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findMine(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<NotificationItem[]> {
    return this.notificationsService.findMine(request.user.userId);
  }

  @Get('unread-count')
  countUnread(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<UnreadCount> {
    return this.notificationsService.countUnread(request.user.userId);
  }

  @Patch(':id/read')
  markRead(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<NotificationItem> {
    return this.notificationsService.markRead(request.user.userId, id);
  }
}
