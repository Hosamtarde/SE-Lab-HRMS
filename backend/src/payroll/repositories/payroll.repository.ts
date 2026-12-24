import {
  PayrollRunSummary,
  PayslipFilter,
  PayslipItem,
} from '../payroll.types';

export interface NewPayslip {
  userId: number;
  // YYYY-MM-01
  salaryMonth: string;
  basicSalary: number;
  bonuses: number;
  deductions: number;
  netSalary: number;
  generatedAt: Date;
}

export type PayslipAmounts = Pick<
  NewPayslip,
  'basicSalary' | 'bonuses' | 'deductions' | 'netSalary'
>;

// Repository pattern: the payroll service depends on this contract only. The
// TypeORM implementation (TypeOrmPayrollRepository) is bound to it in
// PayrollModule, so the service never sees TypeORM.
export abstract class PayrollRepository {
  // True when the user exists and is active.
  abstract isActiveEmployee(userId: number): Promise<boolean>;

  // Throws a duplicate record error when the employee already has a payslip
  // for the month (BR-16). Returns the new id.
  abstract create(values: NewPayslip): Promise<number>;

  abstract findById(payrollId: number): Promise<PayslipItem | null>;

  // Newest month first, then by employee name.
  abstract findMany(filter: PayslipFilter): Promise<PayslipItem[]>;

  // One summary per month that has payslips, newest month first.
  abstract summarizeRuns(): Promise<PayrollRunSummary[]>;

  // BR-17: writes only while the payslip is Unpaid. False when nothing was
  // written.
  abstract updateAmountsIfUnpaid(
    payrollId: number,
    amounts: PayslipAmounts,
  ): Promise<boolean>;

  // BR-17: writes only while the payslip is Unpaid, so two calls at the same
  // time cannot both succeed. False when nothing was written.
  abstract markPaidIfUnpaid(payrollId: number, paidAt: Date): Promise<boolean>;
}
