import { DataSource } from 'typeorm';
import { User } from '../../employees/entities/user.entity';
import { Payroll } from '../../payroll/entities/payroll.entity';
import { netSalaryOf } from '../../payroll/money';
import { PaymentStatus } from '../../payroll/payment-status.enum';

interface DemoPayslip {
  salaryMonth: string;
  bonuses: number;
  deductions: number;
  paid: boolean;
}

// Demo payslips of the three seeded users: two paid months and one unpaid.
const MONTHS: DemoPayslip[] = [
  { salaryMonth: '2026-09-01', bonuses: 0, deductions: 0, paid: true },
  { salaryMonth: '2026-10-01', bonuses: 250, deductions: 75.5, paid: true },
  { salaryMonth: '2026-11-01', bonuses: 0, deductions: 120, paid: false },
];

const BASIC_SALARIES: Record<string, number> = {
  SEED_ADMIN: 6500,
  SEED_MANAGER: 5200,
  SEED_EMPLOYEE: 4000,
};

// Idempotent: a payslip is only added when the user has none for that month;
// existing payslips are never changed. Users that do not exist are skipped.
export default async function seedPayroll(
  dataSource: DataSource,
): Promise<void> {
  await dataSource.transaction(async (manager) => {
    for (const [prefix, basicSalary] of Object.entries(BASIC_SALARIES)) {
      const email = process.env[`${prefix}_EMAIL`];
      const user = email ? await manager.findOneBy(User, { email }) : null;
      if (!user) {
        continue;
      }
      for (const month of MONTHS) {
        const exists = await manager.existsBy(Payroll, {
          userId: user.userId,
          salaryMonth: month.salaryMonth,
        });
        if (exists) {
          continue;
        }
        await manager.insert(Payroll, {
          userId: user.userId,
          salaryMonth: month.salaryMonth,
          basicSalary,
          bonuses: month.bonuses,
          deductions: month.deductions,
          netSalary: netSalaryOf(basicSalary, month.bonuses, month.deductions),
          paymentStatus: month.paid ? PaymentStatus.Paid : PaymentStatus.Unpaid,
          paidAt: month.paid
            ? new Date(`${month.salaryMonth.slice(0, 8)}28T09:00:00Z`)
            : null,
          generatedAt: new Date(`${month.salaryMonth.slice(0, 8)}25T09:00:00Z`),
        });
      }
    }
  });
}
