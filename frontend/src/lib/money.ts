const MONEY_MAX = 99999999.99;
const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

export const MONEY_ERROR = 'Enter a non-negative amount with up to two decimals.';

export const toCents = (amount: number) => Math.round(amount * 100);

export const sumMoney = (amounts: number[]) =>
  amounts.reduce((total, amount) => total + toCents(amount), 0) / 100;

export const netOf = (basic: number, bonuses: number, deductions: number) =>
  (toCents(basic) + toCents(bonuses) - toCents(deductions)) / 100;

export function isMoneyText(text: string): boolean {
  return MONEY_PATTERN.test(text.trim()) && Number(text) <= MONEY_MAX;
}

export const moneyOf = (text: string) => (text.trim() === '' ? 0 : Number(text));

export function formatMoney(amount: number): string {
  return `₪${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatMonth(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(year, number - 1, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatDay(timestamp: string): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
