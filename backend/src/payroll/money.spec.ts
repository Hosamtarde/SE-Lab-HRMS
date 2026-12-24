import {
  fromCents,
  moneyTransformer,
  netSalaryOf,
  sumMoney,
  toCents,
} from './money';

describe('money', () => {
  it.each([
    [0.29, 29],
    [4500, 450000],
    [99999999.99, 9999999999],
  ])('turns %s into %s hundredths', (amount, cents) => {
    expect(toCents(amount)).toBe(cents);
  });

  it('turns hundredths back into an amount', () => {
    expect(fromCents(462950)).toBe(4629.5);
  });

  it('calculates the net salary without floating point noise', () => {
    expect(netSalaryOf(0.1, 0.2, 0)).toBe(0.3);
    expect(netSalaryOf(4500, 250, 120.55)).toBe(4629.45);
    expect(netSalaryOf(1000.1, 0, 1000.1)).toBe(0);
    expect(netSalaryOf(100, 0, 100.01)).toBe(-0.01);
  });

  it('adds amounts in hundredths', () => {
    expect(sumMoney([0.1, 0.2, 0.3])).toBe(0.6);
    expect(sumMoney([])).toBe(0);
  });

  describe('moneyTransformer', () => {
    it('writes numbers as text with 2 decimals', () => {
      expect(moneyTransformer.to(4629.5)).toBe('4629.50');
      expect(moneyTransformer.to(0.1 + 0.2)).toBe('0.30');
    });

    it('leaves other values to the query', () => {
      expect(moneyTransformer.to(undefined)).toBeUndefined();
      expect(moneyTransformer.to(null)).toBeNull();
    });

    it('reads DECIMAL text as a number', () => {
      expect(moneyTransformer.from('4629.50')).toBe(4629.5);
      expect(moneyTransformer.from(null)).toBeNull();
    });
  });
});
