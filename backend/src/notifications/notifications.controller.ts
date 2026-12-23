import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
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
} from '../common/docs/error-response';
import { Role } from '../common/enums/role.enum';
import { BEARER_AUTH } from '../swagger.setup';
import {
  NotificationItemDto,
  UnreadCountDto,
} from './dto/notification-response.dto';
import { NotificationsService } from './notifications.service';
import { NotificationItem, UnreadCount } from './notifications.types';

// Every role reads its own notifications. The user comes from the token, so a
// user never reaches the notifications of another user. Notifications are
// created only by the system (RequestDecidedListener), never through the API.
@ApiTags('Notifications')
@ApiBearerAuth(BEARER_AUTH)
@ApiErrorResponse(401, NO_LOGIN)
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Employee)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'List the own notifications, newest first (all roles)',
  })
  @ApiOkResponse({
    description: 'The own notifications',
    type: [NotificationItemDto],
  })
  findMine(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<NotificationItem[]> {
    return this.notificationsService.findMine(request.user.userId);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Count the own unread notifications (all roles)' })
  @ApiOkResponse({
    description: 'The number of unread notifications',
    type: UnreadCountDto,
  })
  countUnread(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<UnreadCount> {
    return this.notificationsService.countUnread(request.user.userId);
  }

  @Patch(':id/read')
  @ApiOperation({
    summary: 'Mark an own notification as read (all roles)',
    description:
      'A notification that is already read stays read. A notification of ' +
      'another user answers 404.',
  })
  @ApiParam({
    name: 'id',
    type: 'integer',
    description: 'Id of the notification',
  })
  @ApiOkResponse({
    description: 'The notification, now read',
    type: NotificationItemDto,
  })
  @ApiErrorResponse(400, INVALID_ID)
  @ApiErrorResponse(404, 'Notification not found')
  markRead(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: { user: AuthenticatedUser },
  ): Promise<NotificationItem> {
    return this.notificationsService.markRead(request.user.userId, id);
  }
}
