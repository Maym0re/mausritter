import { z } from 'zod';
import type { Rng } from '../dice/rng';

/**
 * Factions (SRD "Factions", optional rules; backlog B-065).
 * FAC-1 a goal needs 2–5 progress marks, depending on its complexity (the SRD's own Frog prince example has 6, so up
 *       to 6 are accepted)
 * FAC-2 a faction with at least three resources can field a warband
 * FAC-3 between sessions a faction works towards its current goal: roll d6, +1 per relevant resource it has, −1 per
 *       relevant resource of a rival faction the goal targets; 4–5 marks 1 progress, 6+ marks 2
 * FAC-4 a faction that completes a goal adds a new resource; a goal that reduces another faction's power removes or
 *       changes one of that faction's resources (the GM decides which; the app reminds)
 * FAC-5 players who help or interfere mark or erase 1–3 progress marks, depending on the scale of their interference
 * FAC-6 pick or create 3–4 factions to be the major powers within a hexcrawl (guidance, not enforced)
 */
export const GOAL_MARKS = { min: 2, max: 6 } as const;
export const WARBAND_RESOURCES = 3;
export const INTERFERENCE_MAX = 3;
export const SUGGESTED_FACTIONS = { min: 3, max: 4 } as const;

export const FactionResourceSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(120),
});
export const FactionGoalSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  marks: z.int().min(GOAL_MARKS.min).max(GOAL_MARKS.max),
  progress: z.int().min(0).max(GOAL_MARKS.max),
});
export type FactionResource = z.infer<typeof FactionResourceSchema>;
export type FactionGoal = z.infer<typeof FactionGoalSchema>;

export const isComplete = (goal: Pick<FactionGoal, 'marks' | 'progress'>) => goal.progress >= goal.marks;

/** Progress can't exceed what the goal needs (FAC-1). */
export const goalIsValid = (goal: FactionGoal) => goal.progress <= goal.marks;

/** FAC-2 */
export const canFieldWarband = (resources: readonly unknown[]) => resources.length >= WARBAND_RESOURCES;

/** FAC-3: the goal a faction works on between sessions is the first one in its list that is not complete. */
export function currentGoal<T extends Pick<FactionGoal, 'marks' | 'progress'>>(
  goals: readonly T[],
): T | null {
  return goals.find((g) => !isComplete(g)) ?? null;
}

/** FAC-3: 1–3 → 0, 4–5 → 1, 6+ → 2. */
export function progressFor(total: number): 0 | 1 | 2 {
  if (total >= 6) return 2;
  if (total >= 4) return 1;
  return 0;
}

export type GoalRoll = { roll: number; bonus: number; penalty: number; total: number; marks: 0 | 1 | 2 };

/** FAC-3, rolled once per faction between sessions. */
export function rollGoalProgress(
  rng: Rng,
  input: { relevantResources: number; rivalResources: number },
): GoalRoll {
  const roll = rng.int(1, 6);
  const total = roll + input.relevantResources - input.rivalResources;
  return {
    roll,
    bonus: input.relevantResources,
    penalty: input.rivalResources,
    total,
    marks: progressFor(total),
  };
}

/**
 * Adds (or, with a negative amount, erases) progress, kept within 0…marks. `completed` is true only when this change
 * finishes the goal, which is when FAC-4 asks for a new resource.
 */
export function addProgress<T extends FactionGoal>(goal: T, amount: number): { goal: T; completed: boolean } {
  const progress = Math.max(0, Math.min(goal.marks, goal.progress + amount));
  return { goal: { ...goal, progress }, completed: !isComplete(goal) && progress >= goal.marks };
}

/** FAC-5 */
export const interferenceIsValid = (amount: number) =>
  Number.isInteger(amount) && amount !== 0 && Math.abs(amount) <= INTERFERENCE_MAX;
