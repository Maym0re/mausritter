import type { Rng } from './rng';

/** SRD "Saves": roll d20; success if result ≤ attribute. */
export type SaveMode = 'normal' | 'advantage' | 'disadvantage';

export type SaveResult = {
  readonly target: number;
  readonly mode: SaveMode;
  readonly rolls: readonly number[];
  /** The die that counts: lowest with advantage, highest with disadvantage (SRD "Advantage and Disadvantage"). */
  readonly used: number;
  readonly success: boolean;
};

/** Rule SAVE-1, SAVE-2. */
export function rollSave(rng: Rng, target: number, mode: SaveMode = 'normal'): SaveResult {
  const rolls = mode === 'normal' ? [rng.int(1, 20)] : [rng.int(1, 20), rng.int(1, 20)];
  const used = mode === 'advantage' ? Math.min(...rolls) : Math.max(...rolls);
  return { target, mode, rolls, used, success: used <= target };
}

/** Evaluate a save from a number the player rolled on physical dice. */
export function evaluateSave(target: number, used: number): boolean {
  return used <= target;
}

/** SRD "Luck rolls": X-in-6 chance; happens if d6 ≤ chance. Rule LUCK-1. */
export function rollLuck(rng: Rng, chanceInSix: number): { roll: number; chance: number; happens: boolean } {
  const chance = Math.max(0, Math.min(6, Math.trunc(chanceInSix)));
  const r = rng.int(1, 6);
  return { roll: r, chance, happens: r <= chance };
}

/**
 * SRD "Opposed saves": both roll; the lowest successful roll wins.
 * Returns 'a', 'b' or 'none' (both failed). Equal successful rolls → 'tie' (GM ruling).
 */
export function resolveOpposed(a: SaveResult, b: SaveResult): 'a' | 'b' | 'none' | 'tie' {
  if (!a.success && !b.success) return 'none';
  if (a.success && !b.success) return 'a';
  if (!a.success && b.success) return 'b';
  if (a.used === b.used) return 'tie';
  return a.used < b.used ? 'a' : 'b';
}
