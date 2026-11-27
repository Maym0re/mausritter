/**
 * SRD "Advancement › Level":
 * | Level | Hit Dice | Grit | XP     |
 * | 1     | 1d6      | 0    | 0      |
 * | 2     | 2d6      | 1    | 1000   |
 * | 3     | 3d6      | 2    | 3000   |
 * | 4     | 4d6      | 2    | 6000   |
 * | 5+    | 4d6      | 3    | +5000  |
 * Rules ADV-1 (thresholds), ADV-2 (grit capacity), ADV-3 (hit dice).
 */
export const MAX_LEVEL = 20;

export function xpForLevel(level: number): number {
  assertLevel(level);
  if (level === 1) return 0;
  if (level === 2) return 1000;
  if (level === 3) return 3000;
  if (level === 4) return 6000;
  return 6000 + (level - 4) * 5000;
}

/** Highest level whose XP threshold has been reached (capped at MAX_LEVEL). */
export function levelForXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  return level;
}

export function gritCapacity(level: number): number {
  assertLevel(level);
  if (level === 1) return 0;
  if (level === 2) return 1;
  if (level <= 4) return 2;
  return 3;
}

export function hitDiceCount(level: number): number {
  assertLevel(level);
  return Math.min(level, 4);
}

function assertLevel(level: number): void {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL)
    throw new RangeError(`Invalid level ${level}`);
}
