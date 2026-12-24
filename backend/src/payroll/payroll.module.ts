import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../employees/entities/user.entity';
import { Payroll } from './entities/payroll.entity';
import { PayrollController } from './payroll.controller';
import { PayrollService } from './payroll.service';
import { PayrollRepository } from './repositories/payroll.repository';
import { TypeOrmPayrollRepository } from './repositories/typeorm-payroll.repository';

@Module({
  imports: [TypeOrmModule.forFeature([Payroll, User])],
  controllers: [PayrollController],
  providers: [
    PayrollService,
    { provide: PayrollRepository, useClass: TypeOrmPayrollRepository },
  ],
})
export class PayrollModule {}
