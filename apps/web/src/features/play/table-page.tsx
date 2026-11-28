'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { SEASONS, type ClockPromptDto, type PlayStateDto } from '@mausritter/contracts';
import { TURNS_PER_WATCH } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Input, PageTitle } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { LogFeed } from './log-feed';
import { TablesQuickCard } from '@/features/tables/tables-page';
import { CreaturesCard } from '@/features/characters/creatures';
import { SessionControl } from '@/features/sessions/sessions-page';
import { LiveStatus } from '@/features/campaigns/presence';

/** The GM's session screen (docs/rebuild/09 §5.2): clock + reminders, weather, quick rolls, party, log. */
export function TablePage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const { live } = useCampaignEvents(campaignId);
  const [prompts, setPrompts] = useState<ClockPromptDto[]>([]);

  if (campaign.isPending) return <p className="text-ink-muted">Loading table…</p>;
  if (campaign.isError || campaign.data.role !== 'gm') {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">The table is the GM’s screen</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          Back to the campaign
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageTitle aside={<LiveStatus campaignId={campaignId} where="table" live={live} />}>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · Table{' '}
        <Link
          href={`/c/${campaignId}/map`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          Map
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/notes`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          Notes
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/sites`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          Sites
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/tables`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          Tables
        </Link>{' '}
        {campaign.data.role === 'gm' ? (
          <>
            <Link
              href={`/c/${campaignId}/factions`}
              className="align-middle text-sm font-normal text-accent underline"
            >
              Factions
            </Link>{' '}
          </>
        ) : null}
        <Link
          href={`/c/${campaignId}/generators`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          Generators
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/sessions`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          Sessions
        </Link>
      </PageTitle>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <h2 className="mb-2 font-display text-xl">Session</h2>
            <SessionControl campaignId={campaignId} compact />
          </Card>
          <ClockCard campaignId={campaignId} onPrompts={setPrompts} />
          {prompts.length > 0 ? (
            <PromptsCard campaignId={campaignId} prompts={prompts} onDismiss={() => setPrompts([])} />
          ) : null}
          <WeatherCard campaignId={campaignId} />
          <QuickRolls campaignId={campaignId} />
          <TablesQuickCard campaignId={campaignId} />
          <CreaturesCard campaignId={campaignId} QuickDamage={QuickDamage} />
          <PartyDashboard campaignId={campaignId} />
        </div>
        <LogFeed campaignId={campaignId} isGm />
      </div>
    </div>
  );
}

function usePlayState(campaignId: string) {
  return useQuery(orpc.play.state.queryOptions({ input: { campaignId } }));
}

function useSetPlayState(campaignId: string) {
  const queryClient = useQueryClient();
  return (state: PlayStateDto) =>
    queryClient.setQueryData(orpc.play.state.queryKey({ input: { campaignId } }), state);
}

const STEPS = [
  { label: '+1 Turn', turns: 1 },
  { label: '+3 Turns', turns: 3 },
  { label: '+1 hour', turns: 6 },
  { label: '+1 Watch', turns: TURNS_PER_WATCH },
];

function ClockCard({
  campaignId,
  onPrompts,
}: {
  campaignId: string;
  onPrompts: (p: ClockPromptDto[]) => void;
}) {
  const state = usePlayState(campaignId);
  const setState = useSetPlayState(campaignId);
  const advance = useMutation(
    orpc.play.advance.mutationOptions({
      onSuccess: ({ state: next, prompts }) => {
        setState(next);
        onPrompts(prompts);
      },
    }),
  );
  const setMode = useMutation(orpc.play.setMode.mutationOptions({ onSuccess: setState }));
  if (!state.data) return <Card>Loading clock…</Card>;
  const c = state.data.clock;
  const turnsLeft = 36 - c.turnInWatch + 1;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Clock</h2>
          <p className="mt-1 text-2xl">
            Day {c.day} · <span className="font-display">{c.watchName} Watch</span>
          </p>
          <p className="text-sm text-ink-muted">
            Turn {c.turnInWatch} of 36 · {turnsLeft} until the next Watch
          </p>
        </div>
        <div
          className="flex rounded-full border border-rule p-0.5 text-xs"
          role="radiogroup"
          aria-label="Exploration mode"
        >
          {(['site', 'wilderness'] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={c.mode === m}
              onClick={() => c.mode !== m && setMode.mutate({ campaignId, mode: m })}
              className={`rounded-full px-3 py-1 ${c.mode === m ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'}`}
            >
              {m === 'site' ? 'Adventure site' : 'Wilderness'}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {STEPS.map((s) => (
          <Button
            key={s.label}
            variant="secondary"
            busy={advance.isPending && advance.variables?.turns === s.turns}
            onClick={() => advance.mutate({ campaignId, turns: s.turns })}
          >
            {s.label}
          </Button>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        {c.mode === 'site'
          ? 'One major action per Turn. Encounter checks every 3 Turns; light sources mark usage every 6.'
          : 'One hex per Watch (two through difficult terrain). Encounter checks at the start of the Morning and Evening Watches.'}
      </p>
      <ErrorText>{advance.isError ? errorMessage(advance.error) : null}</ErrorText>
    </Card>
  );
}

function PromptsCard({
  campaignId,
  prompts,
  onDismiss,
}: {
  campaignId: string;
  prompts: ClockPromptDto[];
  onDismiss: () => void;
}) {
  const encounter = useMutation(orpc.play.rollEncounter.mutationOptions());
  const weather = useMutation(orpc.play.rollWeather.mutationOptions());
  return (
    <Card className="border-warn">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl">Reminders</h2>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
      <ul className="mt-2 space-y-3 text-sm">
        {prompts.map((p, i) => (
          <li key={i} className="space-y-1">
            {p.type === 'encounter-check' ? (
              <>
                <p>
                  <strong>Encounter check</strong>
                  {p.count > 1 ? ` ×${p.count}` : ''} —{' '}
                  {p.reason === 'site'
                    ? 'every 3 Turns in an adventure site'
                    : `start of the ${p.reason === 'morning' ? 'Morning' : 'Evening'} Watch`}
                  .
                </p>
                <Button
                  variant="secondary"
                  busy={encounter.isPending}
                  onClick={() => encounter.mutate({ campaignId, hidden: true })}
                >
                  Roll encounter check (hidden)
                </Button>
                {encounter.data ? (
                  <p className="text-ink-muted">
                    Rolled {encounter.data.result}: {encounter.data.detail}
                  </p>
                ) : null}
              </>
            ) : null}
            {p.type === 'light-usage' ? <LightUsage campaignId={campaignId} count={p.count} /> : null}
            {p.type === 'new-day' ? (
              <>
                <p>
                  <strong>Day {p.day} begins.</strong> Roll today’s weather. Any mouse that didn’t rest for a
                  Watch yesterday gains Exhausted.
                </p>
                <Button
                  variant="secondary"
                  busy={weather.isPending}
                  onClick={() => weather.mutate({ campaignId })}
                >
                  Roll weather
                </Button>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Light sources mark usage every 6 Turns: offer one tap per light held in paws or body. */
function LightUsage({ campaignId, count }: { campaignId: string; count: number }) {
  const queryClient = useQueryClient();
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  const sheets = useQueries({
    queries: (party.data ?? []).map((m) =>
      orpc.character.get.queryOptions({ input: { campaignId, characterId: m.id } }),
    ),
  });
  const mark = useMutation(
    orpc.character.markUsage.mutationOptions({
      onSuccess: (sheet) =>
        queryClient.setQueryData(
          orpc.character.get.queryKey({ input: { campaignId, characterId: sheet.id } }),
          sheet,
        ),
    }),
  );
  const [done, setDone] = useState<string[]>([]);
  const lights = sheets.flatMap((q) =>
    q.data
      ? q.data.state.inventory.entries
          .filter(
            (e) =>
              e.kind === 'item' &&
              e.category === 'light' &&
              e.slots.some((s) => !s.startsWith('pack')) &&
              e.usage < e.maxUsage,
          )
          .map((e) => ({ sheet: q.data!, entry: e }))
      : [],
  );
  return (
    <>
      <p>
        <strong>Light sources burn</strong> — mark {count} usage on each light in use.
      </p>
      {lights.length === 0 ? <p className="text-ink-muted">No mouse is holding a light source.</p> : null}
      <div className="flex flex-wrap gap-2">
        {lights.map(({ sheet, entry }) => {
          const key = `${sheet.id}:${entry.id}`;
          return (
            <Button
              key={key}
              variant="secondary"
              disabled={done.includes(key)}
              onClick={() => {
                mark.mutate({ campaignId, characterId: sheet.id, entryId: entry.id, delta: count });
                setDone((d) => [...d, key]);
              }}
            >
              {done.includes(key) ? '✓ ' : ''}
              {sheet.name}: {entry.kind === 'item' ? entry.name : ''}
            </Button>
          );
        })}
      </div>
    </>
  );
}

function WeatherCard({ campaignId }: { campaignId: string }) {
  const state = usePlayState(campaignId);
  const setState = useSetPlayState(campaignId);
  const roll = useMutation(
    orpc.play.rollWeather.mutationOptions({ onSuccess: ({ state: s }) => setState(s) }),
  );
  const season = useMutation(orpc.play.setSeason.mutationOptions({ onSuccess: setState }));
  if (!state.data) return null;
  const w = state.data.weather;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl">Weather</h2>
        <select
          aria-label="Season"
          value={state.data.season}
          onChange={(e) => season.mutate({ campaignId, season: e.target.value as (typeof SEASONS)[number] })}
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm capitalize"
        >
          {SEASONS.map((s) => (
            <option key={s} value={s}>
              {s[0]!.toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {w ? (
        <p className="mt-2">
          <span className="font-display text-2xl">{w.text}</span>{' '}
          {w.poor ? <Badge tone="warn">poor for travel</Badge> : null}
        </p>
      ) : (
        <p className="mt-2 text-ink-muted">Not rolled for day {state.data.clock.day} yet.</p>
      )}
      {w?.poor ? (
        <p className="text-sm text-ink-muted">Each Watch of travel: STR save or gain Exhausted.</p>
      ) : null}
      <Button
        className="mt-3"
        variant="secondary"
        busy={roll.isPending}
        onClick={() => roll.mutate({ campaignId })}
      >
        {w ? 'Reroll weather' : 'Roll weather'}
      </Button>
    </Card>
  );
}

function QuickRolls({ campaignId }: { campaignId: string }) {
  const reaction = useMutation(orpc.play.rollReaction.mutationOptions());
  const encounter = useMutation(orpc.play.rollEncounter.mutationOptions());
  const luck = useMutation(orpc.play.rollLuck.mutationOptions());
  const [chance, setChance] = useState(2);
  const [question, setQuestion] = useState('');
  return (
    <Card>
      <h2 className="font-display text-xl">Quick rolls</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          busy={reaction.isPending}
          onClick={() => reaction.mutate({ campaignId, hidden: false })}
        >
          Reaction (2d6)
        </Button>
        <Button
          variant="secondary"
          busy={encounter.isPending}
          onClick={() => encounter.mutate({ campaignId, hidden: true })}
        >
          Encounter check
        </Button>
      </div>
      <form
        className="mt-3 flex flex-wrap items-center gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          luck.mutate({ campaignId, chance, label: question.trim() || undefined, hidden: false });
        }}
      >
        <span>Luck</span>
        <select
          aria-label="Chance in six"
          value={chance}
          onChange={(e) => setChance(Number(e.target.value))}
          className="rounded border border-rule bg-paper px-1 py-1"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}-in-6
            </option>
          ))}
        </select>
        <Input
          aria-label="Question"
          placeholder="Is the ferry running?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className="w-48 flex-1"
          maxLength={60}
        />
        <Button type="submit" variant="secondary" busy={luck.isPending}>
          Roll
        </Button>
      </form>
      <p className="mt-2 text-xs text-ink-muted">
        Results appear in the log. Encounter checks are hidden from players.
      </p>
    </Card>
  );
}

function PartyDashboard({ campaignId }: { campaignId: string }) {
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  return (
    <Card>
      <h2 className="mb-3 font-display text-xl">Party</h2>
      {party.data?.every((m) => m.kind === 'npc') ? (
        <p className="text-sm text-ink-muted">No mice yet.</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {party.data
          ?.filter((m) => m.kind !== 'npc')
          .map((m) => (
            <div key={m.id} className="rounded-[var(--radius-card)] border border-rule p-3">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/c/${campaignId}/m/${m.id}`} className="font-display text-lg hover:text-accent">
                  {m.name}
                </Link>
                <span className="text-xs text-ink-muted">L{m.level}</span>
              </div>
              <p className="text-xs text-ink-muted">
                {m.hireling ? `${m.hireling.typeName} (hireling)` : (m.ownerName ?? 'GM')}
              </p>
              <p className="mt-1 text-sm tabular-nums">
                HP {m.hp.current}/{m.hp.max} · STR {m.attributes.str.current} · DEX {m.attributes.dex.current}{' '}
                · WIL {m.attributes.wil.current}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {m.status !== 'active' ? <Badge tone="warn">{m.status}</Badge> : null}
                {m.encumbered ? <Badge tone="warn">encumbered</Badge> : null}
                {m.conditions.map((c, i) => (
                  <Badge key={`${c}-${i}`} tone="warn">
                    {c}
                  </Badge>
                ))}
              </div>
              <QuickDamage campaignId={campaignId} characterId={m.id} />
            </div>
          ))}
      </div>
    </Card>
  );
}

function QuickDamage({ campaignId, characterId }: { campaignId: string; characterId: string }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const damage = useMutation(
    orpc.character.applyDamage.mutationOptions({
      onSuccess: ({ sheet }) => {
        queryClient.setQueryData(orpc.character.get.queryKey({ input: { campaignId, characterId } }), sheet);
        void queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
        setAmount('');
      },
    }),
  );
  return (
    <form
      className="mt-2 flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(amount);
        if (Number.isInteger(n) && n > 0)
          damage.mutate({ campaignId, characterId, amount: n, useArmour: true });
      }}
    >
      <Input
        aria-label="Damage"
        type="number"
        inputMode="numeric"
        min={1}
        max={100}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="w-16 py-1"
      />
      <Button
        type="submit"
        variant="secondary"
        className="px-2 py-1 text-xs"
        busy={damage.isPending}
        disabled={!amount}
      >
        Damage
      </Button>
      {damage.data?.outcome.needsStrSave ? (
        <Link href={`/c/${campaignId}/m/${characterId}`} className="text-xs text-danger underline">
          STR save needed
        </Link>
      ) : null}
      {damage.data?.outcome.died ? <span className="text-xs text-danger">died</span> : null}
    </form>
  );
}
