import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { isDuplicateRecordError } from '../attendance/repositories/attendance.repository';
import { AuthenticatedUser } from '../auth/auth.types';
import {
  PAYSLIP_ISSUED,
  PAYSLIP_PAID,
  PayslipEvent,
} from '../common/events/payslip.event';
import { Role } from '../common/enums/role.enum';
import { CreatePayslipDto } from './dto/create-payslip.dto';
import { PayslipQueryDto } from './dto/payslip-query.dto';
import { UpdatePayslipDto } from './dto/update-payslip.dto';
import { netSalaryOf } from './money';
import { PaymentStatus } from './payment-status.enum';
import { PayrollRunSummary, PayslipItem } from './payroll.types';
import { PayrollRepository } from './repositories/payroll.repository';

export const PAYSLIP_NOT_FOUND = 'Payslip not found';
export const EMPLOYEE_NOT_FOUND = 'Employee not found';
export const PAYSLIP_EXISTS =
  'The employee already has a payslip for this month';
export const PAYSLIP_LOCKED = 'A paid payslip cannot be changed';
export const PAYSLIP_ALREADY_PAID = 'The payslip is already paid';
export const NEGATIVE_NET =
  'The deductions must not be greater than the basic salary plus the bonuses';
export const NOTHING_TO_CHANGE =
  'Send at least one of basicSalary, bonuses or deductions';

@Injectable()
export class PayrollService {
  constructor(
    private readonly payroll: PayrollRepository,
    private readonly events: EventEmitter2,
  ) {}

  // BR-15, BR-16. Only for an active employee. The employee is notified.
  async create(dto: CreatePayslipDto): Promise<PayslipItem> {
    if (!(await this.payroll.isActiveEmployee(dto.userId))) {
      throw new NotFoundException(EMPLOYEE_NOT_FOUND);
    }
    const bonuses = dto.bonuses ?? 0;
    const deductions = dto.deductions ?? 0;
    const netSalary = netSalaryOf(dto.basicSalary, bonuses, deductions);
    if (netSalary < 0) {
      throw new BadRequestException(NEGATIVE_NET);
    }

    let payrollId: number;
    try {
      payrollId = await this.payroll.create({
        userId: dto.userId,
        salaryMonth: `${dto.salaryMonth}-01`,
        basicSalary: dto.basicSalary,
        bonuses,
        deductions,
        netSalary,
        generatedAt: new Date(),
      });
    } catch (error) {
      if (isDuplicateRecordError(error)) {
        throw new ConflictException(PAYSLIP_EXISTS);
      }
      throw error;
    }

    const payslip = await this.read(payrollId);
    await this.events.emitAsync(
      PAYSLIP_ISSUED,
      new PayslipEvent(payrollId, payslip.userId, payslip.salaryMonth),
    );
    return payslip;
  }

  findAll(query: PayslipQueryDto): Promise<PayslipItem[]> {
    return this.payroll.findMany({
      salaryMonth: query.month,
      departmentId: query.departmentId,
    });
  }

  findRuns(): Promise<PayrollRunSummary[]> {
    return this.payroll.summarizeRuns();
  }

  findMine(user: AuthenticatedUser): Promise<PayslipItem[]> {
    return this.payroll.findMany({ userId: user.userId });
  }

  // BR-18: the HR Admin opens every payslip, everyone else only their own.
  // Another user's payslip answers 404, so its existence is not revealed.
  async findOne(
    user: AuthenticatedUser,
    payrollId: number,
  ): Promise<PayslipItem> {
    const payslip = await this.payroll.findById(payrollId);
    if (
      !payslip ||
      (user.role !== Role.HRAdmin && payslip.userId !== user.userId)
    ) {
      throw new NotFoundException(PAYSLIP_NOT_FOUND);
    }
    return payslip;
  }

  // BR-17: only an Unpaid payslip is changed. BR-15: the net is calculated
  // again from the new amounts.
  async update(payrollId: number, dto: UpdatePayslipDto): Promise<PayslipItem> {
    if (
      dto.basicSalary === undefined &&
      dto.bonuses === undefined &&
      dto.deductions === undefined
    ) {
      throw new BadRequestException(NOTHING_TO_CHANGE);
    }
    const current = await this.read(payrollId);
    if (current.paymentStatus === PaymentStatus.Paid) {
      throw new ConflictException(PAYSLIP_LOCKED);
    }
    const basicSalary = dto.basicSalary ?? current.basicSalary;
    const bonuses = dto.bonuses ?? current.bonuses;
    const deductions = dto.deductions ?? current.deductions;
    const netSalary = netSalaryOf(basicSalary, bonuses, deductions);
    if (netSalary < 0) {
      throw new BadRequestException(NEGATIVE_NET);
    }
    const written = await this.payroll.updateAmountsIfUnpaid(payrollId, {
      basicSalary,
      bonuses,
      deductions,
      netSalary,
    });
    if (!written) {
      throw new ConflictException(PAYSLIP_LOCKED);
    }
    return this.read(payrollId);
  }

  // BR-17: a payslip is paid once and is then locked. The employee is
  // notified.
  async pay(payrollId: number): Promise<PayslipItem> {
    const current = await this.read(payrollId);
    if (current.paymentStatus === PaymentStatus.Paid) {
      throw new ConflictException(PAYSLIP_ALREADY_PAID);
    }
    const written = await this.payroll.markPaidIfUnpaid(payrollId, new Date());
    if (!written) {
      throw new ConflictException(PAYSLIP_ALREADY_PAID);
    }
    const payslip = await this.read(payrollId);
    await this.events.emitAsync(
      PAYSLIP_PAID,
      new PayslipEvent(payrollId, payslip.userId, payslip.salaryMonth),
    );
    return payslip;
  }

  private async read(payrollId: number): Promise<PayslipItem> {
    const payslip = await this.payroll.findById(payrollId);
    if (!payslip) {
      throw new NotFoundException(PAYSLIP_NOT_FOUND);
    }
    return payslip;
  }
}
