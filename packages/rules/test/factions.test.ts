import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  FactionGoalSchema,
  GOAL_MARKS,
  addProgress,
  canFieldWarband,
  currentGoal,
  interferenceIsValid,
  progressFor,
  rollGoalProgress,
  scriptedRng,
  seededRng,
  srd,
} from '../src';

const goal = (marks: number, progress = 0) => ({
  id: `g${marks}${progress}`,
  name: 'Capture a fortress',
  marks,
  progress,
});

describe('factions (FAC-1…FAC-5)', () => {
  it('FAC-1: goals need 2–6 marks; progress never exceeds them', () => {
    expect(FactionGoalSchema.safeParse(goal(1)).success).toBe(false);
    expect(FactionGoalSchema.safeParse(goal(2)).success).toBe(true);
    expect(FactionGoalSchema.safeParse(goal(6)).success).toBe(true);
    expect(FactionGoalSchema.safeParse(goal(7)).success).toBe(false);
  });

  it('FAC-2: three resources field a warband', () => {
    expect(canFieldWarband(['a', 'b'])).toBe(false);
    expect(canFieldWarband(['a', 'b', 'c'])).toBe(true);
  });

  it('FAC-3: the current goal is the first that is not complete', () => {
    expect(currentGoal([goal(2, 2), goal(3, 1), goal(5)])).toMatchObject({ marks: 3 });
    expect(currentGoal([goal(2, 2)])).toBeNull();
  });

  it('FAC-3: d6 + relevant resources − rival resources; 4–5 → 1 mark, 6+ → 2', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 9].map(progressFor)).toEqual([0, 0, 0, 1, 1, 2, 2, 2]);
    expect(progressFor(-1)).toBe(0);
    expect(rollGoalProgress(scriptedRng([3]), { relevantResources: 2, rivalResources: 0 })).toEqual({
      roll: 3,
      bonus: 2,
      penalty: 0,
      total: 5,
      marks: 1,
    });
    expect(rollGoalProgress(scriptedRng([6]), { relevantResources: 0, rivalResources: 3 })).toMatchObject({
      total: 3,
      marks: 0,
    });
  });

  it('FAC-4: completing a goal is reported once; progress stays within 0…marks', () => {
    const done = addProgress(goal(3, 2), 2);
    expect(done).toMatchObject({ goal: { progress: 3 }, completed: true });
    expect(addProgress(done.goal, 1).completed).toBe(false);
    expect(addProgress(goal(3, 1), -3).goal.progress).toBe(0);
  });

  it('FAC-5: players mark or erase 1–3 progress', () => {
    expect([-3, -1, 1, 3].every(interferenceIsValid)).toBe(true);
    expect([0, 4, -4, 1.5].some(interferenceIsValid)).toBe(false);
  });

  it('property: a roll always lands on 0, 1 or 2 marks and progress stays in range', () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer({ min: 0, max: 10 }),
        fc.integer({ min: 0, max: 10 }),
        fc.integer({ min: GOAL_MARKS.min, max: GOAL_MARKS.max }),
        (seed, mine, theirs, marks) => {
          const r = rollGoalProgress(seededRng(String(seed)), {
            relevantResources: mine,
            rivalResources: theirs,
          });
          expect(r.roll).toBeGreaterThanOrEqual(1);
          expect(r.roll).toBeLessThanOrEqual(6);
          expect([0, 1, 2]).toContain(r.marks);
          const after = addProgress(goal(marks), r.marks).goal.progress;
          expect(after).toBeGreaterThanOrEqual(0);
          expect(after).toBeLessThanOrEqual(marks);
        },
      ),
    );
  });

  it('SRD example factions are transcribed: 10 factions, three goals each, valid marks', () => {
    expect(srd.EXAMPLE_FACTIONS).toHaveLength(10);
    expect(srd.EXAMPLE_FACTIONS_BY_KEY.get('rat-bandits')).toMatchObject({
      resources: ['Ruthless gang', 'Secret hideout'],
      goals: [{ marks: 2 }, { marks: 3 }, { name: 'Capture a fortress', marks: 4 }],
    });
    for (const f of srd.EXAMPLE_FACTIONS)
      for (const g of f.goals) {
        expect(g.marks).toBeGreaterThanOrEqual(GOAL_MARKS.min);
        expect(g.marks).toBeLessThanOrEqual(GOAL_MARKS.max);
      }
  });
});
