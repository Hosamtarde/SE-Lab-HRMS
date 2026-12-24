export type PaymentStatus = 'Unpaid' | 'Paid';

// One payslip of GET /api/payroll, /api/payroll/me and /api/payroll/:id.
// salaryMonth is YYYY-MM. Amounts are numbers with at most 2 decimals; the
// net is calculated by the server.
export interface Payslip {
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
  paidAt: string | null;
  generatedAt: string;
}

// One month of GET /api/payroll/runs, newest first.
export interface PayrollRun {
  salaryMonth: string;
  employees: number;
  paid: number;
  basicSalary: number;
  bonuses: number;
  deductions: number;
  netSalary: number;
}

// The body of POST /api/payroll.
export interface NewPayslip {
  userId: number;
  salaryMonth: string;
  basicSalary: number;
  bonuses: number;
  deductions: number;
}

// The body of PATCH /api/payroll/:id.
export interface PayslipAmounts {
  basicSalary: number;
  bonuses: number;
  deductions: number;
}
