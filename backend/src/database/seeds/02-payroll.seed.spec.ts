import { DataSource, EntityManager } from 'typeorm';
import { User } from '../../employees/entities/user.entity';
import { Payroll } from '../../payroll/entities/payroll.entity';
import { PaymentStatus } from '../../payroll/payment-status.enum';
import seedPayroll from './02-payroll.seed';

describe('payroll seed', () => {
  const manager = {
    findOneBy: jest.fn(),
    existsBy: jest.fn(),
    insert: jest.fn(),
  };
  const dataSource = {
    transaction: (work: (entityManager: EntityManager) => Promise<void>) =>
      work(manager as unknown as EntityManager),
  } as unknown as DataSource;
  const saved = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.SEED_ADMIN_EMAIL = 'admin@hrms.local';
    process.env.SEED_MANAGER_EMAIL = 'manager@hrms.local';
    process.env.SEED_EMPLOYEE_EMAIL = 'employee@hrms.local';
    manager.findOneBy.mockImplementation(
      (_entity: unknown, { email }: { email: string }) =>
        Promise.resolve({ userId: email.length }),
    );
    manager.existsBy.mockResolvedValue(false);
  });

  afterAll(() => {
    process.env = saved;
  });

  it('adds three months for each seeded user, the last one unpaid', async () => {
    await seedPayroll(dataSource);

    expect(manager.insert).toHaveBeenCalledTimes(9);
    expect(manager.findOneBy).toHaveBeenCalledWith(User, {
      email: 'employee@hrms.local',
    });
    expect(manager.insert).toHaveBeenCalledWith(Payroll, {
      userId: 'employee@hrms.local'.length,
      salaryMonth: '2026-10-01',
      basicSalary: 4000,
      bonuses: 250,
      deductions: 75.5,
      netSalary: 4174.5,
      paymentStatus: PaymentStatus.Paid,
      paidAt: new Date('2026-10-28T09:00:00Z'),
      generatedAt: new Date('2026-10-25T09:00:00Z'),
    });
    expect(manager.insert).toHaveBeenCalledWith(
      Payroll,
      expect.objectContaining({
        salaryMonth: '2026-11-01',
        paymentStatus: PaymentStatus.Unpaid,
        paidAt: null,
      }),
    );
  });

  it('never adds a month that already has a payslip', async () => {
    manager.existsBy.mockResolvedValue(true);

    await seedPayroll(dataSource);

    expect(manager.existsBy).toHaveBeenCalledTimes(9);
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('skips users without an email or without an account', async () => {
    delete process.env.SEED_ADMIN_EMAIL;
    manager.findOneBy.mockImplementation(
      (_entity: unknown, { email }: { email: string }) =>
        Promise.resolve(email.startsWith('manager') ? null : { userId: 3 }),
    );

    await seedPayroll(dataSource);

    expect(manager.findOneBy).toHaveBeenCalledTimes(2);
    expect(manager.insert).toHaveBeenCalledTimes(3);
  });
});
