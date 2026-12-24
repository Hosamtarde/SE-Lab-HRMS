import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, Matches, Max, Min } from 'class-validator';
import { MONEY_MAX } from '../money';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

// BR-15: an amount is a number of zero or more with at most 2 decimals.
const moneyRules = (field: string) => [
  IsNumber(
    { allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 },
    { message: `${field} must be a number with at most 2 decimals` },
  ),
  Min(0, { message: `${field} must not be negative` }),
  Max(MONEY_MAX, { message: `${field} must not be greater than ${MONEY_MAX}` }),
];

export const IsMoney = (field: string, example: number) =>
  applyDecorators(
    ApiProperty({ minimum: 0, maximum: MONEY_MAX, example }),
    ...moneyRules(field),
  );

export const IsOptionalMoney = (field: string, example: number) =>
  applyDecorators(
    ApiPropertyOptional({ minimum: 0, maximum: MONEY_MAX, example }),
    IsOptional(),
    ...moneyRules(field),
  );

export const IsSalaryMonth = (field: string, required: boolean) =>
  applyDecorators(
    required
      ? ApiProperty({ pattern: MONTH.source, example: '2026-11' })
      : ApiPropertyOptional({ pattern: MONTH.source, example: '2026-11' }),
    ...(required ? [] : [IsOptional()]),
    Matches(MONTH, { message: `${field} must have the format YYYY-MM` }),
  );
