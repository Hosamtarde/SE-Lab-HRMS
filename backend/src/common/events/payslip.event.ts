// Observer pattern: the payroll module publishes these events after a payslip
// was issued or paid, and the notifications module listens to them. They live
// in common so neither module imports the other.

export const PAYSLIP_ISSUED = 'payslip.issued';
export const PAYSLIP_PAID = 'payslip.paid';

export class PayslipEvent {
  constructor(
    readonly payrollId: number,
    // The employee the payslip belongs to.
    readonly employeeId: number,
    // YYYY-MM
    readonly salaryMonth: string,
  ) {}
}
