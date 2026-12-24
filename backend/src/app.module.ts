import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AttendanceModule } from './attendance/attendance.module';
import { AuthModule } from './auth/auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { buildDatabaseOptions } from './database/database.config';
import { EmployeesModule } from './employees/employees.module';
import { HealthController } from './health/health.controller';
import { NotificationsModule } from './notifications/notifications.module';
import { PayrollModule } from './payroll/payroll.module';
import { RequestsModule } from './requests/requests.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Carries the domain events between modules (Observer pattern).
    EventEmitterModule.forRoot(),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...buildDatabaseOptions(process.env),
        autoLoadEntities: true,
      }),
    }),
    AuthModule,
    EmployeesModule,
    AttendanceModule,
    RequestsModule,
    NotificationsModule,
    DashboardModule,
    PayrollModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
