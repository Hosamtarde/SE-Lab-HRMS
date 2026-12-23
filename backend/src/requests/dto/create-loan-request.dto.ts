import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive, Max } from 'class-validator';
import { IsReason } from './request-rules';

// The largest value of loan_amount, DECIMAL(10,2).
export const LOAN_AMOUNT_MAX = 99999999.99;

// The user comes from the token and the status is always Pending (BR-10), so
// they are not fields here. Unknown fields are stripped.
export class CreateLoanRequestDto {
  @ApiProperty({
    description: 'At most 2 decimals',
    exclusiveMinimum: true,
    minimum: 0,
    maximum: LOAN_AMOUNT_MAX,
    example: 1500.5,
  })
  @IsNumber(
    { allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 },
    { message: 'loanAmount must be a number with at most 2 decimals' },
  )
  @IsPositive({ message: 'loanAmount must be greater than 0' })
  @Max(LOAN_AMOUNT_MAX, {
    message: `loanAmount must not be greater than ${LOAN_AMOUNT_MAX}`,
  })
  loanAmount: number;

  @IsReason()
  reason: string;
}
