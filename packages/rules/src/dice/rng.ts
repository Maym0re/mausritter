/**
 * Randomness is always injected. Rules code never calls Math.random().
 * - seededRng: deterministic (generation, tests, reproducible rerolls)
 * - cryptoRng: unbiased, for authoritative shared rolls on the server
 * - scriptedRng: exact values for tests ("the next d6 shows 4")
 */
export interface Rng {
  /** Uniform integer in [min, max], both inclusive. */
  int(min: number, max: number): number;
}

function assertRange(min: number, max: number): void {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new RangeError(`Invalid range [${min}, ${max}]`);
  }
}

/** cyrb128 string hash → four 32-bit seeds. */
function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** sfc32 PRNG seeded from a string. Same seed → same sequence. */
export function seededRng(seed: string): Rng {
  let [a, b, c, d] = cyrb128(seed);
  const next = (): number => {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  return {
    int(min, max) {
      assertRange(min, max);
      return min + Math.floor(next() * (max - min + 1));
    },
  };
}

/** Derives a stable sub-seed, e.g. deriveSeed(mapSeed, q, r, 'landmark', rerollCount). */
export function deriveSeed(...parts: Array<string | number>): string {
  return parts.join(':');
}

/** Unbiased crypto-backed RNG (Web Crypto, available in Node 20+ and browsers). */
export function cryptoRng(): Rng {
  const buf = new Uint32Array(1);
  return {
    int(min, max) {
      assertRange(min, max);
      const span = max - min + 1;
      const limit = Math.floor(0x1_0000_0000 / span) * span; // rejection sampling avoids modulo bias
      for (;;) {
        globalThis.crypto.getRandomValues(buf);
        const v = buf[0]!;
        if (v < limit) return min + (v % span);
      }
    },
  };
}

/** Test helper: returns the given values in order and checks each fits the requested range. */
export function scriptedRng(values: readonly number[]): Rng & { readonly remaining: number } {
  const queue = [...values];
  return {
    int(min, max) {
      assertRange(min, max);
      const v = queue.shift();
      if (v === undefined) throw new Error(`scriptedRng exhausted (asked for [${min}, ${max}])`);
      if (v < min || v > max) throw new RangeError(`scripted value ${v} outside [${min}, ${max}]`);
      return v;
    },
    get remaining() {
      return queue.length;
    },
  };
}
