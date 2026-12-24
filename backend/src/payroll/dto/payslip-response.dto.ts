import { ApiProperty } from '@nestjs/swagger';
import { PaymentStatus } from '../payment-status.enum';
import { PayrollRunSummary, PayslipItem } from '../payroll.types';

// Documentation of the payroll responses; the service still returns the
// interfaces.

export class PayslipItemDto implements PayslipItem {
  @ApiProperty({ example: 7 })
  payrollId: number;
  @ApiProperty({ example: 3 })
  userId: number;
  @ApiProperty({ example: 'Team Employee' })
  employeeName: string;
  @ApiProperty({ type: String, nullable: true, example: 'Software Developer' })
  position: string | null;
  @ApiProperty({ example: 2 })
  departmentId: number;
  @ApiProperty({ example: 'Information Technology' })
  departmentName: string;
  @ApiProperty({ example: '2026-11', description: 'YYYY-MM' })
  salaryMonth: string;
  @ApiProperty({ example: 4500 })
  basicSalary: number;
  @ApiProperty({ example: 250 })
  bonuses: number;
  @ApiProperty({ example: 120.5 })
  deductions: number;
  /** basicSalary + bonuses - deductions, calculated by the server (BR-15) */
  @ApiProperty({ example: 4629.5 })
  netSalary: number;
  @ApiProperty({ enum: PaymentStatus, example: PaymentStatus.Unpaid })
  paymentStatus: PaymentStatus;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: null,
  })
  paidAt: Date | null;
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-28T09:00:00.000Z',
  })
  generatedAt: Date;
}

export class PayrollRunSummaryDto implements PayrollRunSummary {
  @ApiProperty({ example: '2026-11', description: 'YYYY-MM' })
  salaryMonth: string;
  /** Number of payslips of the month */
  @ApiProperty({ example: 3 })
  employees: number;
  /** Number of those payslips that are Paid */
  @ApiProperty({ example: 1 })
  paid: number;
  @ApiProperty({ example: 13500 })
  basicSalary: number;
  @ApiProperty({ example: 250 })
  bonuses: number;
  @ApiProperty({ example: 120.5 })
  deductions: number;
  @ApiProperty({ example: 13629.5 })
  netSalary: number;
}
