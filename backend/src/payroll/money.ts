import { ValueTransformer } from 'typeorm';

// BR-15: each amount sent by a client is at most this value, so the sum of
// basic salary and bonuses always fits DECIMAL(12,2).
export const MONEY_MAX = 99999999.99;

// Amounts are numbers with at most 2 decimals (checked by the DTOs). All
// arithmetic runs on whole hundredths, so the result has no floating point
// noise. Example: 0.1 + 0.2 gives 0.3, not 0.30000000000000004.
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

// BR-15: net = basic salary + bonuses - deductions, calculated by the server.
export function netSalaryOf(
  basicSalary: number,
  bonuses: number,
  deductions: number,
): number {
  return fromCents(
    toCents(basicSalary) + toCents(bonuses) - toCents(deductions),
  );
}

export function sumMoney(amounts: number[]): number {
  return fromCents(
    amounts.reduce((total, amount) => total + toCents(amount), 0),
  );
}

// The MySQL driver returns DECIMAL values as strings. They are written as
// strings with 2 decimals, so no binary fraction reaches the database.
export const moneyTransformer: ValueTransformer = {
  to: (value: number | null | undefined) =>
    typeof value === 'number' ? fromCents(toCents(value)).toFixed(2) : value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};
