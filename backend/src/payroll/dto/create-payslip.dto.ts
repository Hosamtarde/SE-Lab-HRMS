import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive } from 'class-validator';
import { IsMoney, IsOptionalMoney, IsSalaryMonth } from './payroll-rules';

// The net salary and the status are not fields: the server calculates the net
// (BR-15) and every new payslip is Unpaid.
export class CreatePayslipDto {
  @ApiProperty({ example: 3 })
  @IsInt({ message: 'userId must be an integer' })
  @IsPositive({ message: 'userId must be a positive integer' })
  userId: number;

  @IsSalaryMonth('salaryMonth', true)
  salaryMonth: string;

  @IsMoney('basicSalary', 4500)
  basicSalary: number;

  /** Defaults to 0 */
  @IsOptionalMoney('bonuses', 250)
  bonuses?: number;

  /** Defaults to 0 */
  @IsOptionalMoney('deductions', 120.5)
  deductions?: number;
}
