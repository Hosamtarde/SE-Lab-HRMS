import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive } from 'class-validator';
import { IsSalaryMonth } from './payroll-rules';

export class PayslipQueryDto {
  /** Only the payslips of this month */
  @IsSalaryMonth('month', false)
  month?: string;

  @ApiPropertyOptional({ description: 'Only this department', example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'departmentId must be an integer' })
  @IsPositive({ message: 'departmentId must be a positive integer' })
  departmentId?: number;
}
