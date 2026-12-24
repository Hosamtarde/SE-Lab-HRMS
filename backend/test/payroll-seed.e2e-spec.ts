import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import seedPayroll from '../src/database/seeds/02-payroll.seed';
import { User } from '../src/employees/entities/user.entity';
import { Payroll } from '../src/payroll/entities/payroll.entity';
import { PaymentStatus } from '../src/payroll/payment-status.enum';
import { createAuthTestApp, TEST_EMPLOYEE } from './utils/auth-test-app';

describe('Payroll seed (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  it('adds the demo payslips once and never changes existing rows', async () => {
    const employee = await dataSource.manager.findOneByOrFail(User, {
      email: TEST_EMPLOYEE.email,
    });
    await dataSource.manager.insert(Payroll, {
      userId: employee.userId,
      salaryMonth: '2026-11-01',
      basicSalary: 1,
      bonuses: 0,
      deductions: 0,
      netSalary: 1,
    });

    await seedPayroll(dataSource);
    await seedPayroll(dataSource);

    expect(await dataSource.manager.count(Payroll)).toBe(9);
    expect(
      await dataSource.manager.findOneByOrFail(Payroll, {
        userId: employee.userId,
        salaryMonth: '2026-11-01',
      }),
    ).toMatchObject({
      basicSalary: 1,
      netSalary: 1,
      paymentStatus: PaymentStatus.Unpaid,
    });
    const runs = await dataSource.query<
      { month: string; employees: string; paid: string }[]
    >(
      `SELECT DATE_FORMAT(salary_month, '%Y-%m') AS month,
              COUNT(*) AS employees,
              SUM(payment_status = 'Paid') AS paid
         FROM payrolls GROUP BY salary_month ORDER BY salary_month`,
    );
    expect(
      runs.map((run) => [run.month, Number(run.employees), Number(run.paid)]),
    ).toEqual([
      ['2026-09', 3, 3],
      ['2026-10', 3, 3],
      ['2026-11', 3, 0],
    ]);
  });
});
