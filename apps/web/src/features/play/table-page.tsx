'use client';

import { CardPanel } from '@/features/cards/card-controls';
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
import { useT } from '@/i18n/client';
import { common } from '@/i18n/messages/common';
import { game } from '@/i18n/messages/game';
import { play } from '@/i18n/messages/play';

/** The GM's session screen (docs/rebuild/09 §5.2): clock + reminders, weather, quick rolls, party, log. */
export function TablePage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const { live } = useCampaignEvents(campaignId);
  const [prompts, setPrompts] = useState<ClockPromptDto[]>([]);
  const t = useT(play);
  const tc = useT(common);
  const tg = useT(game);

  if (campaign.isPending) return <p className="text-ink-muted">{t('loadingTable')}</p>;
  if (campaign.isError || campaign.data.role !== 'gm') {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('gmOnlyScreen')}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          {tc('backToCampaign')}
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
        · {t('table')}{' '}
        <Link
          href={`/c/${campaignId}/map`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          {t('navMap')}
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/notes`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          {t('navNotes')}
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/sites`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          {t('navSites')}
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/tables`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          {t('navTables')}
        </Link>{' '}
        {campaign.data.role === 'gm' ? (
          <>
            <Link
              href={`/c/${campaignId}/factions`}
              className="align-middle text-sm font-normal text-accent underline"
            >
              {t('navFactions')}
            </Link>{' '}
          </>
        ) : null}
        <Link
          href={`/c/${campaignId}/generators`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          {t('navGenerators')}
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/sessions`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          {t('navSessions')}
        </Link>{' '}
        <Link
          href={`/c/${campaignId}/present`}
          className="align-middle text-sm font-normal text-accent underline"
        >
          {t('presentLink')}
        </Link>
      </PageTitle>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <h2 className="mb-2 font-heading text-xl">{tg('session')}</h2>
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
        <div className="space-y-5">
          <CardPanel campaignId={campaignId} isGm />
          <LogFeed campaignId={campaignId} isGm />
        </div>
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
  { label: 'step1Turn', turns: 1 },
  { label: 'step3Turns', turns: 3 },
  { label: 'step1Hour', turns: 6 },
  { label: 'step1Watch', turns: TURNS_PER_WATCH },
] as const;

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
  const t = useT(play);
  const tg = useT(game);
  if (!state.data) return <Card>{t('loadingClock')}</Card>;
  const c = state.data.clock;
  const turnsLeft = 36 - c.turnInWatch + 1;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl">{t('clock')}</h2>
          <p className="mt-1 text-2xl">
            {tg('day', { day: c.day })} ·{' '}
            <span className="font-display">{tg('watchName', { name: tg(`watch.${c.watchName}`) })}</span>
          </p>
          <p className="text-sm text-ink-muted">{t('turnOf', { turn: c.turnInWatch, left: turnsLeft })}</p>
        </div>
        <div
          className="flex rounded-full border border-rule p-0.5 text-xs"
          role="radiogroup"
          aria-label={t('explorationMode')}
        >
          {(['site', 'wilderness'] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={c.mode === m}
              onClick={() => c.mode !== m && setMode.mutate({ campaignId, mode: m })}
              className={`rounded-full px-3 py-1 ${c.mode === m ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'}`}
            >
              {tg(`mode.${m}`)}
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
            {t(s.label)}
          </Button>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-muted">{c.mode === 'site' ? t('siteHint') : t('wildernessHint')}</p>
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
  const t = useT(play);
  const tg = useT(game);
  return (
    <Card className="border-warn">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-xl">{t('reminders')}</h2>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onDismiss}>
          {t('dismiss')}
        </Button>
      </div>
      <ul className="mt-2 space-y-3 text-sm">
        {prompts.map((p, i) => (
          <li key={i} className="space-y-1">
            {p.type === 'encounter-check' ? (
              <>
                <p>
                  <strong>{tg('encounterCheck')}</strong>
                  {p.count > 1 ? ` ×${p.count}` : ''} —{' '}
                  {p.reason === 'site'
                    ? t('reasonSite')
                    : p.reason === 'morning'
                      ? t('reasonMorning')
                      : t('reasonEvening')}
                  .
                </p>
                <Button
                  variant="secondary"
                  busy={encounter.isPending}
                  onClick={() => encounter.mutate({ campaignId, hidden: true })}
                >
                  {t('rollEncounterHidden')}
                </Button>
                {encounter.data ? (
                  <p className="text-ink-muted">
                    {t('rolledResult', {
                      result: encounter.data.result ?? '',
                      detail: encounter.data.detail ?? '',
                    })}
                  </p>
                ) : null}
              </>
            ) : null}
            {p.type === 'light-usage' ? <LightUsage campaignId={campaignId} count={p.count} /> : null}
            {p.type === 'new-day' ? (
              <>
                <p>
                  <strong>{t('newDayTitle', { day: p.day })}</strong> {t('newDayText')}
                </p>
                <Button
                  variant="secondary"
                  busy={weather.isPending}
                  onClick={() => weather.mutate({ campaignId })}
                >
                  {t('rollWeather')}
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
  const t = useT(play);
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
        <strong>{t('lightTitle')}</strong> {t('lightText', { count })}
      </p>
      {lights.length === 0 ? <p className="text-ink-muted">{t('noLight')}</p> : null}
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
  const t = useT(play);
  const tc = useT(common);
  const tg = useT(game);
  if (!state.data) return null;
  const w = state.data.weather;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-xl">{tg('weather')}</h2>
        <select
          aria-label={tg('season')}
          value={state.data.season}
          onChange={(e) => season.mutate({ campaignId, season: e.target.value as (typeof SEASONS)[number] })}
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm capitalize"
        >
          {SEASONS.map((s) => (
            <option key={s} value={s}>
              {tc(s)}
            </option>
          ))}
        </select>
      </div>
      {w ? (
        <p className="mt-2">
          <span className="font-heading text-2xl">{w.text}</span>{' '}
          {w.poor ? <Badge tone="warn">{t('poorForTravel')}</Badge> : null}
        </p>
      ) : (
        <p className="mt-2 text-ink-muted">{t('weatherNotRolled', { day: state.data.clock.day })}</p>
      )}
      {w?.poor ? <p className="text-sm text-ink-muted">{t('poorTravelHint')}</p> : null}
      <Button
        className="mt-3"
        variant="secondary"
        busy={roll.isPending}
        onClick={() => roll.mutate({ campaignId })}
      >
        {w ? t('rerollWeather') : t('rollWeather')}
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
  const t = useT(play);
  const tg = useT(game);
  return (
    <Card>
      <h2 className="font-heading text-xl">{t('quickRolls')}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          busy={reaction.isPending}
          onClick={() => reaction.mutate({ campaignId, hidden: false })}
        >
          {t('reaction2d6')}
        </Button>
        <Button
          variant="secondary"
          busy={encounter.isPending}
          onClick={() => encounter.mutate({ campaignId, hidden: true })}
        >
          {tg('encounterCheck')}
        </Button>
      </div>
      <form
        className="mt-3 flex flex-wrap items-center gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          luck.mutate({ campaignId, chance, label: question.trim() || undefined, hidden: false });
        }}
      >
        <span>{tg('luck')}</span>
        <select
          aria-label={t('chanceInSix')}
          value={chance}
          onChange={(e) => setChance(Number(e.target.value))}
          className="rounded border border-rule bg-paper px-1 py-1"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {t('inSix', { n })}
            </option>
          ))}
        </select>
        <Input
          aria-label={t('question')}
          placeholder={t('questionPlaceholder')}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className="w-48 flex-1"
          maxLength={60}
        />
        <Button type="submit" variant="secondary" busy={luck.isPending}>
          {t('roll')}
        </Button>
      </form>
      <p className="mt-2 text-xs text-ink-muted">{t('quickRollsHint')}</p>
    </Card>
  );
}

function PartyDashboard({ campaignId }: { campaignId: string }) {
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  const t = useT(play);
  const tc = useT(common);
  const tg = useT(game);
  return (
    <Card>
      <h2 className="mb-3 font-heading text-xl">{tg('party')}</h2>
      {party.data?.every((m) => m.kind === 'npc') ? (
        <p className="text-sm text-ink-muted">{t('noMice')}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {party.data
          ?.filter((m) => m.kind !== 'npc')
          .map((m) => (
            <div key={m.id} className="rounded-[var(--radius-card)] border border-rule p-3">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/c/${campaignId}/m/${m.id}`} className="font-heading text-lg hover:text-accent">
                  {m.name}
                </Link>
                <span className="text-xs text-ink-muted">{tg('levelShort', { level: m.level })}</span>
              </div>
              <p className="text-xs text-ink-muted">
                {m.hireling ? t('hirelingOf', { type: m.hireling.typeName }) : (m.ownerName ?? tc('gm'))}
              </p>
              <p className="mt-1 text-sm tabular-nums">
                {tg('hp')} {m.hp.current}/{m.hp.max} · {tg('str')} {m.attributes.str.current} · {tg('dex')}{' '}
                {m.attributes.dex.current} · {tg('wil')} {m.attributes.wil.current}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {m.status !== 'active' ? <Badge tone="warn">{tg(`status.${m.status}`)}</Badge> : null}
                {m.encumbered ? <Badge tone="warn">{tg('encumbered')}</Badge> : null}
                {m.conditions.map((c, i) => (
                  <Badge key={`${c.key}-${i}`} tone="warn">
                    {c.key === 'custom' ? (c.label ?? tg('condition.custom')) : tg(`condition.${c.key}`)}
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
  const t = useT(play);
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
        aria-label={t('damage')}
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
        {t('damage')}
      </Button>
      {damage.data?.outcome.needsStrSave ? (
        <Link href={`/c/${campaignId}/m/${characterId}`} className="text-xs text-danger underline">
          {t('strSaveNeeded')}
        </Link>
      ) : null}
      {damage.data?.outcome.died ? <span className="text-xs text-danger">{t('died')}</span> : null}
    </form>
  );
}
