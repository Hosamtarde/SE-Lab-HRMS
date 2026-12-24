import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import {
  PAYSLIP_ISSUED,
  PAYSLIP_PAID,
  PayslipEvent,
} from '../common/events/payslip.event';
import { Role } from '../common/enums/role.enum';
import { PaymentStatus } from './payment-status.enum';
import {
  EMPLOYEE_NOT_FOUND,
  NEGATIVE_NET,
  NOTHING_TO_CHANGE,
  PAYSLIP_ALREADY_PAID,
  PAYSLIP_EXISTS,
  PAYSLIP_LOCKED,
  PAYSLIP_NOT_FOUND,
  PayrollService,
} from './payroll.service';
import { PayslipItem } from './payroll.types';

function payslip(changes: Partial<PayslipItem> = {}): PayslipItem {
  return {
    payrollId: 7,
    userId: 3,
    employeeName: 'Team Employee',
    position: 'Software Developer',
    departmentId: 2,
    departmentName: 'Information Technology',
    salaryMonth: '2026-11',
    basicSalary: 4500,
    bonuses: 250,
    deductions: 120.5,
    netSalary: 4629.5,
    paymentStatus: PaymentStatus.Unpaid,
    paidAt: null,
    generatedAt: new Date('2026-11-28T09:00:00Z'),
    ...changes,
  };
}

const duplicate = () =>
  new QueryFailedError('INSERT INTO payrolls', [], {
    code: 'ER_DUP_ENTRY',
  } as unknown as Error);

describe('PayrollService', () => {
  const repository = {
    isActiveEmployee: jest.fn(),
    create: jest.fn(),
    findById: jest.fn(),
    findMany: jest.fn(),
    summarizeRuns: jest.fn(),
    updateAmountsIfUnpaid: jest.fn(),
    markPaidIfUnpaid: jest.fn(),
  };
  const events = { emitAsync: jest.fn() };
  const service = new PayrollService(repository, events as never);
  const admin = { userId: 1, email: 'a@x.com', role: Role.HRAdmin };
  const employee = { userId: 3, email: 'e@x.com', role: Role.Employee };
  const manager = { userId: 2, email: 'm@x.com', role: Role.Manager };

  beforeEach(() => {
    jest.clearAllMocks();
    repository.isActiveEmployee.mockResolvedValue(true);
    repository.create.mockResolvedValue(7);
    repository.findById.mockResolvedValue(payslip());
    repository.updateAmountsIfUnpaid.mockResolvedValue(true);
    repository.markPaidIfUnpaid.mockResolvedValue(true);
  });

  describe('create', () => {
    const dto = {
      userId: 3,
      salaryMonth: '2026-11',
      basicSalary: 4500,
      bonuses: 250,
      deductions: 120.5,
    };

    it('saves the payslip with the net calculated by the server and notifies the employee', async () => {
      await expect(service.create(dto)).resolves.toEqual(payslip());

      expect(repository.create).toHaveBeenCalledWith({
        userId: 3,
        salaryMonth: '2026-11-01',
        basicSalary: 4500,
        bonuses: 250,
        deductions: 120.5,
        netSalary: 4629.5,
        generatedAt: expect.any(Date) as Date,
      });
      expect(events.emitAsync).toHaveBeenCalledWith(
        PAYSLIP_ISSUED,
        new PayslipEvent(7, 3, '2026-11'),
      );
    });

    it('uses 0 for missing bonuses and deductions', async () => {
      await service.create({
        userId: 3,
        salaryMonth: '2026-11',
        basicSalary: 0.1,
      });

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ bonuses: 0, deductions: 0, netSalary: 0.1 }),
      );
    });

    it('rounds in hundredths without floating point noise', async () => {
      await service.create({
        ...dto,
        basicSalary: 0.1,
        bonuses: 0.2,
        deductions: 0,
      });

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ netSalary: 0.3 }),
      );
    });

    it('answers 404 for an unknown or inactive employee', async () => {
      repository.isActiveEmployee.mockResolvedValue(false);

      await expect(service.create(dto)).rejects.toThrow(
        new NotFoundException(EMPLOYEE_NOT_FOUND),
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('answers 400 when the deductions make the net negative', async () => {
      await expect(
        service.create({ ...dto, bonuses: 0, deductions: 4500.01 }),
      ).rejects.toThrow(new BadRequestException(NEGATIVE_NET));
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('answers 409 for a second payslip of the same month', async () => {
      repository.create.mockRejectedValue(duplicate());

      await expect(service.create(dto)).rejects.toThrow(
        new ConflictException(PAYSLIP_EXISTS),
      );
      expect(events.emitAsync).not.toHaveBeenCalled();
    });

    it('lets other database errors through', async () => {
      const failure = new Error('connection lost');
      repository.create.mockRejectedValue(failure);

      await expect(service.create(dto)).rejects.toBe(failure);
    });

    it('answers 404 when the new payslip cannot be read back', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.create(dto)).rejects.toThrow(
        new NotFoundException(PAYSLIP_NOT_FOUND),
      );
    });
  });

  it('lists the payslips with the month and department filters', async () => {
    repository.findMany.mockResolvedValue([payslip()]);

    await expect(
      service.findAll({ month: '2026-11', departmentId: 2 }),
    ).resolves.toEqual([payslip()]);
    expect(repository.findMany).toHaveBeenCalledWith({
      salaryMonth: '2026-11',
      departmentId: 2,
    });
  });

  it('lists the runs', async () => {
    repository.summarizeRuns.mockResolvedValue([]);

    await expect(service.findRuns()).resolves.toEqual([]);
  });

  it('lists only the own payslips', async () => {
    repository.findMany.mockResolvedValue([]);

    await service.findMine(manager);
    expect(repository.findMany).toHaveBeenCalledWith({ userId: 2 });
  });

  describe('findOne', () => {
    it('opens any payslip for the HR Admin', async () => {
      await expect(service.findOne(admin, 7)).resolves.toEqual(payslip());
    });

    it('opens the own payslip for an employee', async () => {
      await expect(service.findOne(employee, 7)).resolves.toEqual(payslip());
    });

    it("answers 404 for another user's payslip", async () => {
      await expect(service.findOne(manager, 7)).rejects.toThrow(
        new NotFoundException(PAYSLIP_NOT_FOUND),
      );
    });

    it('answers 404 for an unknown payslip', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.findOne(admin, 99)).rejects.toThrow(
        new NotFoundException(PAYSLIP_NOT_FOUND),
      );
    });
  });

  describe('update', () => {
    it('keeps the amounts not sent and calculates the net again', async () => {
      await service.update(7, { bonuses: 300 });

      expect(repository.updateAmountsIfUnpaid).toHaveBeenCalledWith(7, {
        basicSalary: 4500,
        bonuses: 300,
        deductions: 120.5,
        netSalary: 4679.5,
      });
    });

    it('answers 400 when no amount is sent', async () => {
      await expect(service.update(7, {})).rejects.toThrow(
        new BadRequestException(NOTHING_TO_CHANGE),
      );
      expect(repository.findById).not.toHaveBeenCalled();
    });

    it('answers 400 when the net would be negative', async () => {
      await expect(service.update(7, { deductions: 5000 })).rejects.toThrow(
        new BadRequestException(NEGATIVE_NET),
      );
    });

    it('answers 409 for a paid payslip', async () => {
      repository.findById.mockResolvedValue(
        payslip({ paymentStatus: PaymentStatus.Paid }),
      );

      await expect(service.update(7, { bonuses: 1 })).rejects.toThrow(
        new ConflictException(PAYSLIP_LOCKED),
      );
      expect(repository.updateAmountsIfUnpaid).not.toHaveBeenCalled();
    });

    it('answers 409 when the payslip was paid meanwhile', async () => {
      repository.updateAmountsIfUnpaid.mockResolvedValue(false);

      await expect(service.update(7, { bonuses: 1 })).rejects.toThrow(
        new ConflictException(PAYSLIP_LOCKED),
      );
    });

    it('answers 404 for an unknown payslip', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.update(99, { bonuses: 1 })).rejects.toThrow(
        new NotFoundException(PAYSLIP_NOT_FOUND),
      );
    });
  });

  describe('pay', () => {
    it('marks the payslip as paid and notifies the employee', async () => {
      const paid = payslip({ paymentStatus: PaymentStatus.Paid });
      repository.findById
        .mockResolvedValueOnce(payslip())
        .mockResolvedValueOnce(paid);

      await expect(service.pay(7)).resolves.toBe(paid);
      expect(repository.markPaidIfUnpaid).toHaveBeenCalledWith(
        7,
        expect.any(Date),
      );
      expect(events.emitAsync).toHaveBeenCalledWith(
        PAYSLIP_PAID,
        new PayslipEvent(7, 3, '2026-11'),
      );
    });

    it('answers 409 for a paid payslip', async () => {
      repository.findById.mockResolvedValue(
        payslip({ paymentStatus: PaymentStatus.Paid }),
      );

      await expect(service.pay(7)).rejects.toThrow(
        new ConflictException(PAYSLIP_ALREADY_PAID),
      );
      expect(events.emitAsync).not.toHaveBeenCalled();
    });

    it('answers 409 when another call paid it first', async () => {
      repository.markPaidIfUnpaid.mockResolvedValue(false);

      await expect(service.pay(7)).rejects.toThrow(
        new ConflictException(PAYSLIP_ALREADY_PAID),
      );
      expect(events.emitAsync).not.toHaveBeenCalled();
    });
  });
});
