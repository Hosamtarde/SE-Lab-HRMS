import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './entities/notification.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PayslipListener } from './payslip.listener';
import { NotificationsRepository } from './repositories/notifications.repository';
import { RequestDecidedListener } from './request-decided.listener';

@Module({
  imports: [TypeOrmModule.forFeature([Notification])],
  controllers: [NotificationsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    RequestDecidedListener,
    PayslipListener,
  ],
  exports: [TypeOrmModule],
})
export class NotificationsModule {}
