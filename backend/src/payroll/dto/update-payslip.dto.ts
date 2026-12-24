import { IsOptionalMoney } from './payroll-rules';

// Only while the payslip is Unpaid (BR-17). At least one amount is needed;
// the server calculates the net again (BR-15).
export class UpdatePayslipDto {
  @IsOptionalMoney('basicSalary', 4500)
  basicSalary?: number;

  @IsOptionalMoney('bonuses', 300)
  bonuses?: number;

  @IsOptionalMoney('deductions', 0)
  deductions?: number;
}
