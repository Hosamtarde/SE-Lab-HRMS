import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Department } from '../../employees/entities/department.entity';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';
import { Payroll } from '../entities/payroll.entity';
import { PaymentStatus } from '../payment-status.enum';
import {
  PayrollRunSummary,
  PayslipFilter,
  PayslipItem,
} from '../payroll.types';
import {
  NewPayslip,
  PayrollRepository,
  PayslipAmounts,
} from './payroll.repository';

interface PayslipRow {
  payrollId: number | string;
  userId: number | string;
  employeeName: string;
  position: string | null;
  departmentId: number | string;
  departmentName: string;
  salaryMonth: string;
  basicSalary: string;
  bonuses: string;
  deductions: string;
  netSalary: string;
  paymentStatus: PaymentStatus;
  paidAt: Date | null;
  generatedAt: Date;
}

interface RunRow {
  salaryMonth: string;
  employees: string;
  paid: string | null;
  basicSalary: string;
  bonuses: string;
  deductions: string;
  netSalary: string;
}

export function toPayslipItem(row: PayslipRow): PayslipItem {
  return {
    payrollId: Number(row.payrollId),
    userId: Number(row.userId),
    employeeName: row.employeeName,
    position: row.position,
    departmentId: Number(row.departmentId),
    departmentName: row.departmentName,
    salaryMonth: row.salaryMonth,
    basicSalary: Number(row.basicSalary),
    bonuses: Number(row.bonuses),
    deductions: Number(row.deductions),
    netSalary: Number(row.netSalary),
    paymentStatus: row.paymentStatus,
    paidAt: row.paidAt,
    generatedAt: row.generatedAt,
  };
}

export function toRunSummary(row: RunRow): PayrollRunSummary {
  return {
    salaryMonth: row.salaryMonth,
    employees: Number(row.employees),
    paid: Number(row.paid ?? 0),
    basicSalary: Number(row.basicSalary),
    bonuses: Number(row.bonuses),
    deductions: Number(row.deductions),
    netSalary: Number(row.netSalary),
  };
}

@Injectable()
export class TypeOrmPayrollRepository extends PayrollRepository {
  constructor(
    @InjectRepository(Payroll)
    private readonly payrolls: Repository<Payroll>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {
    super();
  }

  isActiveEmployee(userId: number): Promise<boolean> {
    return this.users.existsBy({ userId, status: true });
  }

  async create(values: NewPayslip): Promise<number> {
    const { identifiers } = await this.payrolls.insert(values);
    return identifiers[0].payrollId as number;
  }

  async findById(payrollId: number): Promise<PayslipItem | null> {
    const row = await this.payslipQuery()
      .where('payroll.payroll_id = :payrollId', { payrollId })
      .getRawOne<PayslipRow>();
    return row ? toPayslipItem(row) : null;
  }

  async findMany(filter: PayslipFilter): Promise<PayslipItem[]> {
    const query = this.payslipQuery();
    if (filter.salaryMonth) {
      query.andWhere('payroll.salary_month = :salaryMonth', {
        salaryMonth: `${filter.salaryMonth}-01`,
      });
    }
    if (filter.departmentId !== undefined) {
      query.andWhere('profile.department_id = :departmentId', {
        departmentId: filter.departmentId,
      });
    }
    if (filter.userId !== undefined) {
      query.andWhere('payroll.user_id = :userId', { userId: filter.userId });
    }
    const rows = await query
      .orderBy('payroll.salary_month', 'DESC')
      .addOrderBy('employee.first_name', 'ASC')
      .addOrderBy('employee.last_name', 'ASC')
      .addOrderBy('payroll.payroll_id', 'DESC')
      .getRawMany<PayslipRow>();
    return rows.map(toPayslipItem);
  }

  async summarizeRuns(): Promise<PayrollRunSummary[]> {
    const rows = await this.payrolls
      .createQueryBuilder('payroll')
      .select("DATE_FORMAT(payroll.salary_month, '%Y-%m')", 'salaryMonth')
      .addSelect('COUNT(*)', 'employees')
      .addSelect('SUM(payroll.payment_status = :paid)', 'paid')
      .addSelect('SUM(payroll.basic_salary)', 'basicSalary')
      .addSelect('SUM(payroll.bonuses)', 'bonuses')
      .addSelect('SUM(payroll.deductions)', 'deductions')
      .addSelect('SUM(payroll.net_salary)', 'netSalary')
      .setParameter('paid', PaymentStatus.Paid)
      .groupBy('payroll.salary_month')
      .orderBy('payroll.salary_month', 'DESC')
      .getRawMany<RunRow>();
    return rows.map(toRunSummary);
  }

  async updateAmountsIfUnpaid(
    payrollId: number,
    amounts: PayslipAmounts,
  ): Promise<boolean> {
    const result = await this.payrolls.update(
      { payrollId, paymentStatus: PaymentStatus.Unpaid },
      amounts,
    );
    return (result.affected ?? 0) > 0;
  }

  async markPaidIfUnpaid(payrollId: number, paidAt: Date): Promise<boolean> {
    const result = await this.payrolls.update(
      { payrollId, paymentStatus: PaymentStatus.Unpaid },
      { paymentStatus: PaymentStatus.Paid, paidAt },
    );
    return (result.affected ?? 0) > 0;
  }

  private payslipQuery(): SelectQueryBuilder<Payroll> {
    return this.payrolls
      .createQueryBuilder('payroll')
      .innerJoin(User, 'employee', 'employee.user_id = payroll.user_id')
      .innerJoin(
        EmployeeProfile,
        'profile',
        'profile.user_id = payroll.user_id',
      )
      .innerJoin(
        Department,
        'department',
        'department.department_id = profile.department_id',
      )
      .select('payroll.payroll_id', 'payrollId')
      .addSelect('payroll.user_id', 'userId')
      .addSelect(
        "CONCAT(employee.first_name, ' ', employee.last_name)",
        'employeeName',
      )
      .addSelect('profile.position', 'position')
      .addSelect('profile.department_id', 'departmentId')
      .addSelect('department.department_name', 'departmentName')
      .addSelect("DATE_FORMAT(payroll.salary_month, '%Y-%m')", 'salaryMonth')
      .addSelect('payroll.basic_salary', 'basicSalary')
      .addSelect('payroll.bonuses', 'bonuses')
      .addSelect('payroll.deductions', 'deductions')
      .addSelect('payroll.net_salary', 'netSalary')
      .addSelect('payroll.payment_status', 'paymentStatus')
      .addSelect('payroll.paid_at', 'paidAt')
      .addSelect('payroll.generated_at', 'generatedAt');
  }
}
