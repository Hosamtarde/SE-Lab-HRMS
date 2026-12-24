import { Repository } from 'typeorm';
import { User } from '../../employees/entities/user.entity';
import { Payroll } from '../entities/payroll.entity';
import { PaymentStatus } from '../payment-status.enum';
import {
  toPayslipItem,
  toRunSummary,
  TypeOrmPayrollRepository,
} from './typeorm-payroll.repository';

const ROW = {
  payrollId: '7',
  userId: '3',
  employeeName: 'Team Employee',
  position: 'Software Developer',
  departmentId: '2',
  departmentName: 'Information Technology',
  salaryMonth: '2026-11',
  basicSalary: '4500.00',
  bonuses: '250.00',
  deductions: '120.50',
  netSalary: '4629.50',
  paymentStatus: PaymentStatus.Unpaid,
  paidAt: null,
  generatedAt: new Date('2026-11-28T09:00:00Z'),
};

function fakeBuilder() {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const name of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'innerJoin',
    'orderBy',
    'addOrderBy',
    'groupBy',
    'setParameter',
  ]) {
    builder[name] = (...args: unknown[]) => {
      calls.push([name, args]);
      return builder;
    };
  }
  builder.getRawOne = jest.fn();
  builder.getRawMany = jest.fn();
  return { builder, calls };
}

describe('TypeOrmPayrollRepository', () => {
  let query: ReturnType<typeof fakeBuilder>;
  const payrolls = {
    insert: jest.fn(),
    update: jest.fn(),
    createQueryBuilder: jest.fn(() => query.builder),
  };
  const users = { existsBy: jest.fn() };
  const repository = new TypeOrmPayrollRepository(
    payrolls as unknown as Repository<Payroll>,
    users as unknown as Repository<User>,
  );
  const conditions = () =>
    query.calls
      .filter(([name]) => name === 'where' || name === 'andWhere')
      .map(([, args]) => args);

  beforeEach(() => {
    jest.clearAllMocks();
    query = fakeBuilder();
  });

  it('maps a raw row to numbers', () => {
    expect(toPayslipItem(ROW)).toMatchObject({
      payrollId: 7,
      userId: 3,
      departmentId: 2,
      basicSalary: 4500,
      deductions: 120.5,
      netSalary: 4629.5,
    });
  });

  it('maps a run row to numbers, with no paid payslips as 0', () => {
    expect(
      toRunSummary({
        salaryMonth: '2026-11',
        employees: '3',
        paid: null,
        basicSalary: '13500.00',
        bonuses: '0.00',
        deductions: '0.10',
        netSalary: '13499.90',
      }),
    ).toEqual({
      salaryMonth: '2026-11',
      employees: 3,
      paid: 0,
      basicSalary: 13500,
      bonuses: 0,
      deductions: 0.1,
      netSalary: 13499.9,
    });
  });

  it('checks for an active employee', async () => {
    users.existsBy.mockResolvedValue(true);

    await expect(repository.isActiveEmployee(3)).resolves.toBe(true);
    expect(users.existsBy).toHaveBeenCalledWith({ userId: 3, status: true });
  });

  it('inserts a payslip and returns its id', async () => {
    payrolls.insert.mockResolvedValue({ identifiers: [{ payrollId: 9 }] });
    const values = {
      userId: 3,
      salaryMonth: '2026-11-01',
      basicSalary: 1,
      bonuses: 0,
      deductions: 0,
      netSalary: 1,
      generatedAt: new Date('2026-11-25T09:00:00Z'),
    };

    await expect(repository.create(values)).resolves.toBe(9);
    expect(payrolls.insert).toHaveBeenCalledWith(values);
  });

  it('reads one payslip with its employee and department', async () => {
    (query.builder.getRawOne as jest.Mock).mockResolvedValue(ROW);

    await expect(repository.findById(7)).resolves.toMatchObject({
      payrollId: 7,
      employeeName: 'Team Employee',
    });
    expect(conditions()).toEqual([
      ['payroll.payroll_id = :payrollId', { payrollId: 7 }],
    ]);
    expect(query.calls.filter(([name]) => name === 'innerJoin').length).toBe(3);
  });

  it('answers null for an unknown payslip', async () => {
    (query.builder.getRawOne as jest.Mock).mockResolvedValue(undefined);

    await expect(repository.findById(99)).resolves.toBeNull();
  });

  it('lists every payslip, newest month first, then by name', async () => {
    (query.builder.getRawMany as jest.Mock).mockResolvedValue([ROW]);

    await expect(repository.findMany({})).resolves.toHaveLength(1);
    expect(conditions()).toEqual([]);
    expect(query.calls.filter(([name]) => name.endsWith('rderBy'))).toEqual([
      ['orderBy', ['payroll.salary_month', 'DESC']],
      ['addOrderBy', ['employee.first_name', 'ASC']],
      ['addOrderBy', ['employee.last_name', 'ASC']],
      ['addOrderBy', ['payroll.payroll_id', 'DESC']],
    ]);
  });

  it('applies the month, department and user filters', async () => {
    (query.builder.getRawMany as jest.Mock).mockResolvedValue([]);

    await repository.findMany({
      salaryMonth: '2026-11',
      departmentId: 2,
      userId: 3,
    });
    expect(conditions()).toEqual([
      ['payroll.salary_month = :salaryMonth', { salaryMonth: '2026-11-01' }],
      ['profile.department_id = :departmentId', { departmentId: 2 }],
      ['payroll.user_id = :userId', { userId: 3 }],
    ]);
  });

  it('sums the payslips per month in the database', async () => {
    (query.builder.getRawMany as jest.Mock).mockResolvedValue([]);

    await expect(repository.summarizeRuns()).resolves.toEqual([]);
    expect(query.calls).toContainEqual(['groupBy', ['payroll.salary_month']]);
    expect(query.calls).toContainEqual([
      'setParameter',
      ['paid', PaymentStatus.Paid],
    ]);
  });

  it.each<[number | undefined, boolean]>([
    [1, true],
    [0, false],
    [undefined, false],
  ])(
    'changes amounts only while Unpaid (affected %s)',
    async (affected, written) => {
      payrolls.update.mockResolvedValue({ affected });
      const amounts = {
        basicSalary: 1,
        bonuses: 0,
        deductions: 0,
        netSalary: 1,
      };

      await expect(repository.updateAmountsIfUnpaid(7, amounts)).resolves.toBe(
        written,
      );
      expect(payrolls.update).toHaveBeenCalledWith(
        { payrollId: 7, paymentStatus: PaymentStatus.Unpaid },
        amounts,
      );
    },
  );

  it.each<[number | undefined, boolean]>([
    [1, true],
    [0, false],
    [undefined, false],
  ])('pays only while Unpaid (affected %s)', async (affected, written) => {
    payrolls.update.mockResolvedValue({ affected });
    const paidAt = new Date('2026-12-01T10:00:00Z');

    await expect(repository.markPaidIfUnpaid(7, paidAt)).resolves.toBe(written);
    expect(payrolls.update).toHaveBeenCalledWith(
      { payrollId: 7, paymentStatus: PaymentStatus.Unpaid },
      { paymentStatus: PaymentStatus.Paid, paidAt },
    );
  });
});
