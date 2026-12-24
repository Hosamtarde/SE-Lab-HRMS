import { PaymentStatus } from './payment-status.enum';

// One payslip as every payroll route answers it. salaryMonth is YYYY-MM;
// the amounts are numbers with 2 decimals.
export interface PayslipItem {
  payrollId: number;
  userId: number;
  employeeName: string;
  position: string | null;
  departmentId: number;
  departmentName: string;
  salaryMonth: string;
  basicSalary: number;
  bonuses: number;
  deductions: number;
  netSalary: number;
  paymentStatus: PaymentStatus;
  paidAt: Date | null;
  generatedAt: Date;
}

// The totals of all payslips of one month (a payroll run).
export interface PayrollRunSummary {
  salaryMonth: string;
  employees: number;
  paid: number;
  basicSalary: number;
  bonuses: number;
  deductions: number;
  netSalary: number;
}

export interface PayslipFilter {
  salaryMonth?: string;
  departmentId?: number;
  userId?: number;
}
