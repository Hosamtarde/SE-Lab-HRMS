import {
  DEMO_RANDOM_SEED,
  DemoRandom,
  hashText,
  mulberry32,
  randomFor,
} from './demo-random';

const sample = (next: () => number, count: number) =>
  Array.from({ length: count }, () => next());

describe('demo random numbers', () => {
  it('hashes a text to the same 32-bit number every time', () => {
    expect(hashText('')).toBe(0x811c9dc5);
    expect(hashText('a')).toBe(0xe40c292c);
    expect(hashText('omar|2026-12-10')).toBe(hashText('omar|2026-12-10'));
    expect(hashText('omar|2026-12-10')).not.toBe(hashText('omar|2026-12-11'));
  });

  it('gives the same sequence for the same seed and another for another seed', () => {
    const first = sample(mulberry32(DEMO_RANDOM_SEED), 20);
    expect(sample(mulberry32(DEMO_RANDOM_SEED), 20)).toEqual(first);
    expect(sample(mulberry32(DEMO_RANDOM_SEED + 1), 20)).not.toEqual(first);
    for (const value of first) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('never uses Math.random', () => {
    const spy = jest.spyOn(Math, 'random');
    randomFor('any', 'parts').fraction();
    new DemoRandom(7).int(1, 6);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('draws whole numbers inside the bounds, both included', () => {
    const random = new DemoRandom(42);
    const values = Array.from({ length: 2000 }, () => random.int(3, 6));
    expect(new Set(values)).toEqual(new Set([3, 4, 5, 6]));
  });

  it('answers chance with about the given probability', () => {
    const random = new DemoRandom(42);
    const hits = Array.from({ length: 10000 }, () => random.chance(0.2)).filter(
      Boolean,
    ).length;
    expect(hits).toBeGreaterThan(1800);
    expect(hits).toBeLessThan(2200);
    expect(new DemoRandom(1).chance(0)).toBe(false);
    expect(new DemoRandom(1).chance(1)).toBe(true);
  });

  it('gives each part of the story its own fixed numbers', () => {
    const a = randomFor('attendance', 'omar', '2026-12-10');
    const b = randomFor('attendance', 'omar', '2026-12-10');
    const other = randomFor('attendance', 'sara', '2026-12-10');
    const first = [a.fraction(), a.fraction()];
    expect([b.fraction(), b.fraction()]).toEqual(first);
    expect([other.fraction(), other.fraction()]).not.toEqual(first);
  });
});
