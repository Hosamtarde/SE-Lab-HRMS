// Deterministic pseudo-random numbers for the demo data, so every environment
// that runs the demo seed on the same day gets the same story. Never used for
// anything secret: the passwords of the demo employees use crypto instead.

// Fixed seed of the demo story.
export const DEMO_RANDOM_SEED = 0x48524d53;

// FNV-1a: a 32-bit hash of a text.
export function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

// Mulberry32: a small generator with a 32-bit state. Returns numbers in [0, 1).
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class DemoRandom {
  private readonly next: () => number;

  constructor(seed: number) {
    this.next = mulberry32(seed);
  }

  // A number in [0, 1).
  fraction(): number {
    return this.next();
  }

  // A whole number from min to max, both included.
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  // true with the given probability.
  chance(probability: number): boolean {
    return this.next() < probability;
  }
}

// A generator for one part of the story, for example ('attendance', 'omar',
// '2026-12-10'). The same parts always give the same numbers, whatever else
// was generated before.
export function randomFor(...parts: string[]): DemoRandom {
  return new DemoRandom(hashText(`${DEMO_RANDOM_SEED}|${parts.join('|')}`));
}
