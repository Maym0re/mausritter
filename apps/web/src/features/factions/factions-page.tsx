'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { FactionDto } from '@mausritter/contracts';
import { GOAL_MARKS, INTERFERENCE_MAX, SUGGESTED_FACTIONS, srd } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Field, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { LiveStatus } from '@/features/campaigns/presence';

const RULE_TEXT: Record<string, string> = {
  TOO_MANY_FACTIONS: 'A campaign can have up to 12 factions.',
  UNKNOWN_EXAMPLE: 'That example faction does not exist.',
  PROGRESS_OVER_MARKS: 'A goal cannot have more progress than marks.',
  NO_CURRENT_GOAL: 'Every goal is complete. Add a new goal first.',
  UNKNOWN_GOAL: 'That goal no longer exists.',
  UNKNOWN_RESOURCE: 'One of those resources no longer exists.',
  RIVAL_IS_SELF: 'A faction cannot be its own rival.',
};

function factionError(error: unknown) {
  if (error instanceof ORPCError && error.code === 'FACTION_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule && RULE_TEXT[rule]) return RULE_TEXT[rule];
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT')
    return 'Changed elsewhere first. The latest version is loaded; try again.';
  return errorMessage(error);
}

const selectClass =
  'rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-2 text-sm text-ink';

/** Factions (docs/rules/factions.md): the major powers of the hexcrawl, their resources and goals. GM only. */
export function FactionsPage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const isGm = campaign.data?.role === 'gm';
  const factions = useQuery({ ...orpc.factions.list.queryOptions({ input: { campaignId } }), enabled: isGm });
  const { live } = useCampaignEvents(campaignId);

  if (campaign.isPending) return <p className="text-ink-muted">Loading…</p>;
  if (!isGm) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Factions are the GM’s</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          Back to the campaign
        </Link>
      </Card>
    );
  }
  const list = factions.data ?? [];
  return (
    <div className="space-y-5">
      <PageTitle aside={<LiveStatus campaignId={campaignId} where="other" live={live} />}>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data!.name}
        </Link>{' '}
        · Factions
      </PageTitle>
      <p className="text-sm text-ink-muted">
        The major powers of your hexcrawl. Between sessions, roll for each faction’s current goal: d6, +1 for
        each relevant resource, −1 for each relevant resource of a rival the goal targets; 4–5 marks one
        progress, 6+ marks two.
        {factions.isSuccess && (list.length < SUGGESTED_FACTIONS.min || list.length > SUGGESTED_FACTIONS.max)
          ? ` The SRD suggests ${SUGGESTED_FACTIONS.min}–${SUGGESTED_FACTIONS.max} factions; you have ${list.length}.`
          : null}
      </p>
      <NewFaction campaignId={campaignId} />
      {list.length ? (
        <ul className="space-y-4" aria-label="Factions">
          {list.map((f) => (
            <li key={f.id}>
              <FactionCard campaignId={campaignId} faction={f} others={list.filter((o) => o.id !== f.id)} />
            </li>
          ))}
        </ul>
      ) : factions.isSuccess ? (
        <p className="text-sm text-ink-muted">
          No factions yet. Start from an SRD example or write your own.
        </p>
      ) : null}
    </div>
  );
}

function NewFaction({ campaignId }: { campaignId: string }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [example, setExample] = useState('');
  const create = useMutation(
    orpc.factions.create.mutationOptions({
      onSuccess: () => {
        setName('');
        setExample('');
        void queryClient.invalidateQueries({ queryKey: orpc.factions.list.key() });
      },
    }),
  );
  return (
    <Card>
      <form
        className="flex flex-wrap items-end gap-3"
        aria-label="New faction"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ campaignId, name: name.trim(), ...(example ? { example } : {}) });
        }}
      >
        <label className="text-xs text-ink-muted">
          Start from
          <select
            value={example}
            className={`mt-1 block ${selectClass}`}
            onChange={(e) => {
              setExample(e.target.value);
              const picked = srd.EXAMPLE_FACTIONS_BY_KEY.get(e.target.value);
              if (picked) setName(picked.name);
            }}
          >
            <option value="">Blank faction</option>
            {srd.EXAMPLE_FACTIONS.map((f) => (
              <option key={f.key} value={f.key}>
                SRD: {f.name}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Field label="Faction name" htmlFor="faction-name">
            <Input
              id="faction-name"
              value={name}
              maxLength={80}
              required
              placeholder="e.g. The Tunnellers guild"
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
        <Button type="submit" busy={create.isPending}>
          Add faction
        </Button>
      </form>
      <ErrorText>{create.isError ? factionError(create.error) : null}</ErrorText>
    </Card>
  );
}

type Goal = FactionDto['goals'][number];

function Pips({ goal }: { goal: Goal }) {
  return (
    <span
      className="font-mono tracking-widest text-accent"
      aria-label={`${goal.progress} of ${goal.marks} progress`}
    >
      {'●'.repeat(goal.progress)}
      <span className="text-ink-muted">{'○'.repeat(goal.marks - goal.progress)}</span>
    </span>
  );
}

function FactionCard({
  campaignId,
  faction,
  others,
}: {
  campaignId: string;
  faction: FactionDto;
  others: FactionDto[];
}) {
  const queryClient = useQueryClient();
  const ref = { campaignId, factionId: faction.id };
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.factions.list.key() });
  const [newResource, setNewResource] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [newMarks, setNewMarks] = useState(3);
  const [amount, setAmount] = useState(1);
  const [completedGoal, setCompletedGoal] = useState<string | null>(null);

  const update = useMutation(orpc.factions.update.mutationOptions({ onSuccess: refresh, onError: refresh }));
  const remove = useMutation(orpc.factions.delete.mutationOptions({ onSuccess: refresh }));
  const interfere = useMutation(
    orpc.factions.interfere.mutationOptions({
      onSuccess: (r, vars) => {
        if (r.completed) setCompletedGoal(faction.goals.find((g) => g.id === vars.goalId)?.name ?? null);
        refresh();
      },
    }),
  );
  const save = (patch: {
    name?: string;
    notes?: string;
    resources?: { id?: string; name: string }[];
    goals?: { id?: string; name: string; marks: number; progress: number }[];
  }) => update.mutate({ ...ref, expectedVersion: faction.version, ...patch });
  const goalsInput = (goals: Goal[]) =>
    goals.map(({ id, name, marks, progress }) => ({ id, name, marks, progress }));

  const error = update.error ?? remove.error ?? interfere.error;
  return (
    <Card>
      <article aria-label={faction.name} className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">
            {faction.name}{' '}
            {faction.canFieldWarband ? (
              <span title="Three or more resources: can field a warband (FAC-2)">
                <Badge tone="warn">can field a warband</Badge>
              </span>
            ) : null}
          </h2>
          <Button
            variant="ghost"
            className="px-2 py-1 text-xs"
            busy={remove.isPending}
            onClick={() => {
              if (confirm(`Delete ${faction.name}?`)) remove.mutate(ref);
            }}
          >
            Delete
          </Button>
        </header>

        {completedGoal ? (
          <div
            role="status"
            className="rounded-[var(--radius-card)] border border-moss bg-paper-sunken p-3 text-sm"
          >
            <p className="font-medium">
              “{completedGoal}” is complete. Add a new resource for {faction.name} (FAC-4).
            </p>
            <p className="mt-1 text-ink-muted">
              If the goal reduced another faction’s power, remove or change one of its resources too.
            </p>
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-2">
          <section aria-label="Resources">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">Resources</h3>
            <ul className="space-y-1 text-sm">
              {faction.resources.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span>{r.name}</span>
                  <button
                    type="button"
                    className="text-xs text-ink-muted hover:text-warn"
                    aria-label={`Remove ${r.name}`}
                    onClick={() => save({ resources: faction.resources.filter((x) => x.id !== r.id) })}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="mt-2 flex gap-2"
              aria-label="Add a resource"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newResource.trim()) return;
                save({ resources: [...faction.resources, { name: newResource.trim() }] });
                setNewResource('');
                setCompletedGoal(null);
              }}
            >
              <Input
                aria-label="New resource"
                value={newResource}
                maxLength={120}
                placeholder="e.g. Hidden fortress"
                onChange={(e) => setNewResource(e.target.value)}
              />
              <Button type="submit" variant="secondary" busy={update.isPending}>
                Add
              </Button>
            </form>
          </section>

          <section aria-label="Goals">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">Goals</h3>
            <ul className="space-y-2 text-sm">
              {faction.goals.map((g, i) => (
                <li key={g.id} className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pips goal={g} />
                    <span className={g.complete ? 'text-ink-muted line-through' : ''}>{g.name}</span>
                    {g.id === faction.currentGoalId ? <Badge tone="ok">current</Badge> : null}
                    {g.complete ? <Badge>complete</Badge> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Button
                      variant="ghost"
                      className="px-2 py-0.5 text-xs"
                      aria-label={`The mice helped: ${g.name}`}
                      disabled={g.complete}
                      onClick={() => interfere.mutate({ ...ref, goalId: g.id, amount })}
                    >
                      +{amount} helped
                    </Button>
                    <Button
                      variant="ghost"
                      className="px-2 py-0.5 text-xs"
                      aria-label={`The mice interfered: ${g.name}`}
                      disabled={g.progress === 0}
                      onClick={() => interfere.mutate({ ...ref, goalId: g.id, amount: -amount })}
                    >
                      −{amount} interfered
                    </Button>
                    {!g.complete && g.id !== faction.currentGoalId ? (
                      <Button
                        variant="ghost"
                        className="px-2 py-0.5 text-xs"
                        onClick={() =>
                          save({ goals: goalsInput([g, ...faction.goals.filter((x) => x.id !== g.id)]) })
                        }
                      >
                        Work on this next
                      </Button>
                    ) : null}
                    <button
                      type="button"
                      className="text-ink-muted hover:text-warn"
                      aria-label={`Remove goal ${g.name}`}
                      onClick={() => save({ goals: goalsInput(faction.goals.filter((_, j) => j !== i)) })}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {faction.goals.length ? (
              <label className="mt-2 flex items-center gap-2 text-xs text-ink-muted">
                Players’ help or interference marks or erases
                <select
                  value={amount}
                  className={selectClass}
                  onChange={(e) => setAmount(Number(e.target.value))}
                >
                  {Array.from({ length: INTERFERENCE_MAX }, (_, k) => k + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                progress (FAC-5)
              </label>
            ) : null}
            <form
              className="mt-2 flex flex-wrap gap-2"
              aria-label="Add a goal"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newGoal.trim()) return;
                save({
                  goals: [
                    ...goalsInput(faction.goals),
                    { name: newGoal.trim(), marks: newMarks, progress: 0 },
                  ],
                });
                setNewGoal('');
              }}
            >
              <Input
                aria-label="New goal"
                className="min-w-40 flex-1"
                value={newGoal}
                maxLength={160}
                placeholder="e.g. Capture a fortress"
                onChange={(e) => setNewGoal(e.target.value)}
              />
              <select
                aria-label="Progress marks"
                value={newMarks}
                className={selectClass}
                onChange={(e) => setNewMarks(Number(e.target.value))}
              >
                {Array.from(
                  { length: GOAL_MARKS.max - GOAL_MARKS.min + 1 },
                  (_, k) => k + GOAL_MARKS.min,
                ).map((n) => (
                  <option key={n} value={n}>
                    {'○'.repeat(n)}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="secondary" busy={update.isPending}>
                Add goal
              </Button>
            </form>
          </section>
        </div>

        <AdvanceGoal
          campaignId={campaignId}
          faction={faction}
          others={others}
          onCompleted={(name) => setCompletedGoal(name)}
        />

        <NotesForm
          key={faction.version}
          faction={faction}
          busy={update.isPending}
          onSave={(notes) => save({ notes })}
        />
        <ErrorText>{error ? factionError(error) : null}</ErrorText>
      </article>
    </Card>
  );
}

/** Keyed by version, so a change saved elsewhere replaces the draft. */
function NotesForm({
  faction,
  busy,
  onSave,
}: {
  faction: FactionDto;
  busy: boolean;
  onSave: (notes: string) => void;
}) {
  const [notes, setNotes] = useState(faction.notes);
  return (
    <form
      aria-label="Faction notes"
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(notes);
      }}
    >
      <Field label="Notes (signs of the current goal, rumours to seed)" htmlFor={`notes-${faction.id}`}>
        <Textarea
          id={`notes-${faction.id}`}
          value={notes}
          maxLength={4000}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      {notes !== faction.notes ? (
        <Button type="submit" variant="secondary" busy={busy}>
          Save notes
        </Button>
      ) : null}
    </form>
  );
}

function AdvanceGoal({
  campaignId,
  faction,
  others,
  onCompleted,
}: {
  campaignId: string;
  faction: FactionDto;
  others: FactionDto[];
  onCompleted: (goalName: string) => void;
}) {
  const queryClient = useQueryClient();
  const [relevant, setRelevant] = useState<string[]>([]);
  const [rivalId, setRivalId] = useState('');
  const [rivalRelevant, setRivalRelevant] = useState<string[]>([]);
  const advance = useMutation(
    orpc.factions.advance.mutationOptions({
      onSuccess: (r) => {
        const goal = faction.goals.find((g) => g.id === r.goalId);
        if (r.completed && goal) onCompleted(goal.name);
        void queryClient.invalidateQueries({ queryKey: orpc.factions.list.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.play.log.key() });
      },
    }),
  );
  const current = faction.goals.find((g) => g.id === faction.currentGoalId);
  if (!current) return <p className="text-sm text-ink-muted">Every goal is complete. Add a new goal.</p>;
  const rival = others.find((o) => o.id === rivalId);
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  const last = advance.data;
  return (
    <form
      aria-label="Roll goal progress"
      className="space-y-3 rounded-[var(--radius-card)] border border-rule bg-paper-sunken p-3"
      onSubmit={(e) => {
        e.preventDefault();
        advance.mutate({
          campaignId,
          factionId: faction.id,
          relevantResourceIds: relevant,
          ...(rival ? { rival: { factionId: rival.id, resourceIds: rivalRelevant } } : {}),
        });
      }}
    >
      <p className="text-sm font-medium">Between sessions: work towards “{current.name}”</p>
      {faction.resources.length ? (
        <fieldset className="text-sm">
          <legend className="text-xs text-ink-muted">Relevant resources (+1 each)</legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {faction.resources.map((r) => (
              <label key={r.id} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={relevant.includes(r.id)}
                  onChange={() => setRelevant(toggle(relevant, r.id))}
                />
                {r.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {others.length ? (
        <div className="space-y-1 text-sm">
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            Rival targeted by this goal
            <select
              value={rivalId}
              className={selectClass}
              onChange={(e) => {
                setRivalId(e.target.value);
                setRivalRelevant([]);
              }}
            >
              <option value="">None</option>
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          {rival?.resources.length ? (
            <fieldset>
              <legend className="text-xs text-ink-muted">Their relevant resources (−1 each)</legend>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {rival.resources.map((r) => (
                  <label key={r.id} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={rivalRelevant.includes(r.id)}
                      onChange={() => setRivalRelevant(toggle(rivalRelevant, r.id))}
                    />
                    {r.name}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" busy={advance.isPending}>
          Roll progress
        </Button>
        {last ? (
          <p role="status" className="text-sm">
            d6 {last.roll.roll} +{last.roll.bonus} −{last.roll.penalty} = <strong>{last.roll.total}</strong> →{' '}
            {last.roll.marks === 0 ? 'no progress' : `${last.roll.marks} progress`}
          </p>
        ) : null}
      </div>
      <ErrorText>{advance.isError ? factionError(advance.error) : null}</ErrorText>
    </form>
  );
}
