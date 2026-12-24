import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePayslipDto } from './create-payslip.dto';
import { PayslipQueryDto } from './payslip-query.dto';
import { UpdatePayslipDto } from './update-payslip.dto';

async function errorsOf<T extends object>(
  type: new () => T,
  body: object,
): Promise<string[]> {
  const errors = await validate(plainToInstance(type, body));
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

const VALID = {
  userId: 3,
  salaryMonth: '2026-11',
  basicSalary: 4500,
  bonuses: 250.5,
  deductions: 0,
};

describe('payroll DTOs', () => {
  it('accepts a valid payslip, with or without bonuses and deductions', async () => {
    expect(await errorsOf(CreatePayslipDto, VALID)).toEqual([]);
    expect(
      await errorsOf(CreatePayslipDto, {
        userId: 3,
        salaryMonth: '2026-01',
        basicSalary: 0,
      }),
    ).toEqual([]);
  });

  it.each([
    [{ basicSalary: -1 }, 'basicSalary must not be negative'],
    [{ bonuses: 1.234 }, 'bonuses must be a number with at most 2 decimals'],
    [
      { deductions: '10' },
      'deductions must be a number with at most 2 decimals',
    ],
    [
      { basicSalary: 100000000 },
      'basicSalary must not be greater than 99999999.99',
    ],
    [{ salaryMonth: '2026-13' }, 'salaryMonth must have the format YYYY-MM'],
    [{ salaryMonth: '2026-11-01' }, 'salaryMonth must have the format YYYY-MM'],
    [{ userId: 0 }, 'userId must be a positive integer'],
    [{ userId: 1.5 }, 'userId must be an integer'],
  ])('rejects %j', async (change, message) => {
    expect(await errorsOf(CreatePayslipDto, { ...VALID, ...change })).toContain(
      message,
    );
  });

  it('requires the basic salary and the month', async () => {
    const errors = await errorsOf(CreatePayslipDto, { userId: 3 });

    expect(errors).toEqual(
      expect.arrayContaining([
        'basicSalary must not be negative',
        'salaryMonth must have the format YYYY-MM',
      ]),
    );
  });

  it('accepts any subset of the amounts in an update', async () => {
    expect(await errorsOf(UpdatePayslipDto, {})).toEqual([]);
    expect(await errorsOf(UpdatePayslipDto, { bonuses: 10.1 })).toEqual([]);
    expect(await errorsOf(UpdatePayslipDto, { deductions: -0.01 })).toEqual([
      'deductions must not be negative',
    ]);
  });

  it('reads the list filters from the query string', async () => {
    expect(
      await errorsOf(PayslipQueryDto, { month: '2026-11', departmentId: '2' }),
    ).toEqual([]);
    expect(await errorsOf(PayslipQueryDto, { departmentId: 'x' })).toContain(
      'departmentId must be an integer',
    );
    expect(await errorsOf(PayslipQueryDto, { month: 'nov' })).toEqual([
      'month must have the format YYYY-MM',
    ]);
  });
});
