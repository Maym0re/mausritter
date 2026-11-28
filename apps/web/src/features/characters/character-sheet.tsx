'use client';

import { ShowCardButton } from '@/features/cards/show-card-button';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import {
  ATTRIBUTES,
  CONDITION_KEYS,
  ITEM_TEMPLATES,
  itemFromTemplate,
  moveEntry,
  type AnySlotId,
  type Attribute,
  type ItemTemplateKey,
} from '@mausritter/rules';
import type { z } from 'zod';
import type { AddEntryInput, CharacterSheetDto } from '@mausritter/contracts';
import { APP_NAME } from '@/lib/brand';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, Field, Input, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { InventoryGrid } from './inventory-grid';
import { SavePrompt } from './save-prompt';
import { SpellsCard } from './spells-card';
import { EmployerHirelingsCard, HirelingCard, layoutForKind } from './hirelings';
import { CreaturePanel } from './creatures';
import { LiveStatus } from '@/features/campaigns/presence';
import { Portrait } from './portrait';
import { PurseCard } from './purse-card';
import { useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { common as commonMessages } from '@/i18n/messages/common';
import { game } from '@/i18n/messages/game';
import { sheet as sheetMessages } from '@/i18n/messages/sheet';

const RULES = [
  'SLOT_OCCUPIED',
  'INVALID_PAIR',
  'GRIT_ONLY_FOR_CONDITIONS',
  'GRIT_SLOT_UNAVAILABLE',
  'ATTRIBUTE_REQUIRED',
  'MOUSE_DEAD',
  'NOT_IN_PAW',
  'SPELL_DEPLETED',
  'POWER_OUT_OF_RANGE',
  'BAD_DICE',
  'UNKNOWN_SPELL',
  'NOT_A_SPELL',
] as const;

function ruleMessage(error: unknown, t: Translator<typeof sheetMessages>): string {
  if (error instanceof ORPCError && error.code === 'RULE_VIOLATION') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    const known = RULES.find((r) => r === rule);
    return known ? t(`rule.${known}`) : t('ruleBroken');
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT') return t('mouseConflict');
  return errorMessage(error);
}

export function CharacterSheet({ campaignId, characterId }: { campaignId: string; characterId: string }) {
  const t = useT(sheetMessages);
  const tc = useT(commonMessages);
  const tg = useT(game);
  const router = useRouter();
  const queryClient = useQueryClient();
  const ref = { campaignId, characterId };
  const key = orpc.character.get.queryKey({ input: ref });
  const query = useQuery(orpc.character.get.queryOptions({ input: ref }));
  const { live } = useCampaignEvents(campaignId);
  const [message, setMessage] = useState<string | null>(null);
  const [savePrompt, setSavePrompt] = useState(false);
  const title = query.data?.name;
  useEffect(() => {
    if (title) document.title = `${title} · ${APP_NAME}`;
  }, [title]);

  const apply = (sheet: CharacterSheetDto) => {
    queryClient.setQueryData(key, sheet);
    void queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
  };
  const onError = (error: unknown) => {
    setMessage(ruleMessage(error, t));
    void queryClient.invalidateQueries({ queryKey: key });
  };
  const common = { onSuccess: apply, onError };

  const move = useMutation(
    orpc.character.moveEntry.mutationOptions({
      onMutate: async (input) => {
        await queryClient.cancelQueries({ queryKey: key });
        const prev = queryClient.getQueryData<CharacterSheetDto>(key);
        if (prev) {
          const preview = moveEntry(prev.state.inventory, input.entryId, input.to, {
            layout: layoutForKind(prev.kind),
            level: prev.state.level,
          });
          if (preview.ok)
            queryClient.setQueryData(key, { ...prev, state: { ...prev.state, inventory: preview.value } });
        }
        return { prev };
      },
      onError: (error, _input, context) => {
        if (context?.prev) queryClient.setQueryData(key, context.prev);
        onError(error);
      },
      onSuccess: apply,
    }),
  );
  const usage = useMutation(orpc.character.markUsage.mutationOptions(common));
  const remove = useMutation(orpc.character.removeEntry.mutationOptions(common));
  const give = useMutation(orpc.character.giveEntry.mutationOptions(common));
  const damageRoll = useMutation(orpc.play.roll.mutationOptions({ onError }));
  const others = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  const add = useMutation(orpc.character.addEntry.mutationOptions(common));
  const damage = useMutation(
    orpc.character.applyDamage.mutationOptions({
      onSuccess: ({ sheet, outcome }) => {
        apply(sheet);
        setSavePrompt(outcome.needsStrSave);
        setMessage(
          outcome.died
            ? t('died', { name: sheet.name })
            : t('tookDamage', {
                total: outcome.hpLost + outcome.strLost,
                armour: outcome.prevented ? t('armourStopped', { count: outcome.prevented }) : '',
                str: outcome.strLost ? t('strLost', { count: outcome.strLost }) : '',
              }),
        );
      },
      onError,
    }),
  );
  const strSave = useMutation(
    orpc.character.resolveStrSave.mutationOptions({ ...common, onSettled: () => setSavePrompt(false) }),
  );
  const rest = useMutation(
    orpc.character.rest.mutationOptions({
      onSuccess: ({ sheet, roll, restored }) => {
        apply(sheet);
        setMessage(t('rested', { roll: roll !== null ? t('restRolled', { roll }) : '', restored }));
      },
      onError,
    }),
  );
  const del = useMutation(
    orpc.character.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
        router.replace(`/c/${campaignId}`);
      },
      onError,
    }),
  );

  if (query.isPending) return <p className="text-ink-muted">{t('loadingMouse')}</p>;
  if (query.isError) {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('mouseNotFound')}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          {tc('backToCampaign')}
        </Link>
      </Card>
    );
  }
  const sheet = query.data;
  const s = sheet.state;
  const canEdit = sheet.canEdit;

  const identity: Array<[string, string | null]> =
    sheet.kind === 'mouse'
      ? [
          [tg('background'), sheet.background],
          [
            tg('birthsign'),
            sheet.birthsign
              ? `${sheet.birthsign}${sheet.disposition ? ` (${sheet.disposition})` : ''}`
              : null,
          ],
          [tg('coat'), sheet.coat],
          [tg('physicalDetail'), sheet.physicalDetail],
        ]
      : [];

  return (
    <div className="space-y-5">
      {message ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm"
        >
          {message}
          <button
            className="text-ink-muted hover:text-ink"
            onClick={() => setMessage(null)}
            aria-label={t('dismiss')}
          >
            ✕
          </button>
        </div>
      ) : null}

      {sheet.derived.encumbered ? (
        <p className="rounded-[var(--radius-card)] border border-warn px-3 py-2 text-sm text-warn">
          {t('encumberedNote', {
            required: sheet.derived.requiredSlots,
            capacity: sheet.derived.capacity,
            pips: sheet.derived.pipSlots ? t('pipSlots', { count: sheet.derived.pipSlots }) : '',
          })}
        </p>
      ) : null}

      {/* The sheet itself, arranged like the printed Mausritter character sheet. */}
      <article aria-label={sheet.name} className="border border-rule-strong/80 bg-paper-raised">
        <header className="flex flex-col-reverse gap-5 border-b border-rule p-4 sm:flex-row sm:items-start sm:justify-between md:p-6">
          <div className="min-w-0 flex-1 space-y-3">
            <Link href={`/c/${campaignId}`} className="text-sm text-ink-muted hover:text-ink">
              {t('backCampaign')}
            </Link>
            <h1 className="font-display text-5xl leading-none">{sheet.name}</h1>
            {sheet.kind === 'npc' ? (
              <p className="text-sm text-ink-muted">
                {t('creatureLine', { kind: sheet.creature?.kind ?? '' })}
              </p>
            ) : sheet.kind === 'hireling' ? (
              <p className="text-sm text-ink-muted">
                {t('hirelingLine', {
                  level: s.level,
                  type: sheet.hireling?.typeName.toLowerCase() ?? t('hirelingLower'),
                })}
                {sheet.employer ? t('hiredBy', { name: sheet.employer.name }) : ''}
              </p>
            ) : (
              <dl aria-label={t('identity')} className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                {identity.map(([label, value]) => (
                  <div key={label} className="flex items-baseline gap-2 border-b border-rule pb-1">
                    <dt className="shrink-0 font-heading text-xs font-bold tracking-wide text-ink-muted">
                      {label}
                    </dt>
                    <dd className="min-w-0 truncate" title={value ?? undefined}>
                      {value ?? '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span>{t('playedBy', { name: sheet.owner.displayName ?? t('theGm') })}</span>
              {s.status !== 'active' ? <Badge tone="warn">{tg(`status.${s.status}`)}</Badge> : null}
              {sheet.derived.encumbered ? <Badge tone="warn">{tg('encumbered')}</Badge> : null}
              {sheet.derived.levelUpAvailable ? <Badge tone="ok">{t('levelUpAvailable')}</Badge> : null}
              <LiveStatus campaignId={campaignId} where="sheet" live={live} />
            </div>
            {sheet.gmNotes !== null ? (
              <ShowCardButton campaignId={campaignId} source={{ kind: 'creature', characterId: sheet.id }} />
            ) : null}
          </div>
          <Portrait sheet={sheet} onSaved={apply} />
        </header>

        <div className="border-b border-rule p-4 md:p-6">
          <Scores sheet={sheet} onSaved={apply} onError={onError} />
        </div>

        <section aria-label={tg('inventory')} className="p-4 md:p-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-heading text-xl font-bold">{tg('inventory')}</h2>
            <span className="text-xs text-ink-muted">
              {t('slotsAndArmour', {
                required: sheet.derived.requiredSlots,
                capacity: sheet.derived.capacity,
                armour: sheet.derived.armour,
              })}
            </span>
          </div>
          <InventoryGrid
            layout={layoutForKind(sheet.kind)}
            inventory={s.inventory}
            level={s.level}
            canEdit={canEdit}
            onMove={(entryId, to) => move.mutate({ ...ref, entryId, to })}
            onUsage={(entryId, delta) => delta !== 0 && usage.mutate({ ...ref, entryId, delta })}
            onRemove={(entryId) => remove.mutate({ ...ref, entryId })}
            onRejected={setMessage}
            giveTargets={(others.data ?? [])
              .filter((c) => c.id !== characterId)
              .map((c) => ({ id: c.id, name: c.name }))}
            onGive={(entryId, toCharacterId) => give.mutate({ ...ref, entryId, toCharacterId })}
            onRollDamage={(itemName, die) =>
              damageRoll.mutate({
                campaignId,
                notation: die,
                label: `${sheet.name}: ${itemName}`.slice(0, 60),
              })
            }
            lastRoll={damageRoll.data ? `${damageRoll.data.result ?? ''}` : null}
          />
          {canEdit ? (
            <AddEntry busy={add.isPending} onAdd={(entry, slots) => add.mutate({ ...ref, entry, slots })} />
          ) : null}
        </section>
      </article>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {canEdit ? (
            <Card>
              <h2 className="font-heading text-xl">{t('harmAndHealing')}</h2>
              <DamageForm
                armour={sheet.derived.armour}
                busy={damage.isPending}
                onApply={(amount, useArmour) => damage.mutate({ ...ref, amount, useArmour })}
              />
              {savePrompt ? (
                <SavePrompt
                  campaignId={campaignId}
                  characterId={characterId}
                  attribute="str"
                  score={s.attributes.str.current}
                  disadvantage={sheet.derived.encumbered}
                  label="after STR damage"
                  busy={strSave.isPending}
                  onResolve={(passed) => strSave.mutate({ ...ref, passed })}
                >
                  {sheet.creature?.critical
                    ? t('strSaveCritical', { critical: sheet.creature.critical })
                    : t('strSaveInjured')}
                </SavePrompt>
              ) : null}
              <RestControls
                busy={rest.isPending}
                hpFull={s.hp.current === s.hp.max}
                onRest={(kind, attribute) => rest.mutate({ ...ref, kind, attribute })}
              />
            </Card>
          ) : null}
          <SpellsCard
            sheet={sheet}
            campaignId={campaignId}
            characterId={characterId}
            onSheet={apply}
            onError={onError}
            onMessage={setMessage}
          />
          {sheet.kind === 'npc' ? (
            <CreaturePanel sheet={sheet} campaignId={campaignId} />
          ) : sheet.kind === 'hireling' ? (
            <HirelingCard
              sheet={sheet}
              campaignId={campaignId}
              onSheet={apply}
              onError={onError}
              onMessage={setMessage}
            />
          ) : (
            <EmployerHirelingsCard
              sheet={sheet}
              campaignId={campaignId}
              onSheet={apply}
              onError={onError}
              onMessage={setMessage}
            />
          )}
        </div>
        <div className="space-y-5">
          <PurseCard campaignId={campaignId} characterId={characterId} />
          <Notes sheet={sheet} onSaved={apply} onError={onError} />
          {canEdit ? (
            <div className="flex justify-end">
              <Button
                variant="danger"
                busy={del.isPending}
                onClick={() => confirm(t('deleteConfirm', { name: sheet.name })) && del.mutate(ref)}
              >
                {t('deleteMouse')}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Scores({
  sheet,
  onSaved,
  onError,
}: {
  sheet: CharacterSheetDto;
  onSaved: (s: CharacterSheetDto) => void;
  onError: (e: unknown) => void;
}) {
  const t = useT(sheetMessages);
  const tc = useT(commonMessages);
  const tg = useT(game);
  const [editing, setEditing] = useState(false);
  const s = sheet.state;
  const saveRoll = useMutation(orpc.play.rollSave.mutationOptions());
  const save = useMutation(
    orpc.character.setStats.mutationOptions({
      onSuccess: (next) => {
        onSaved(next);
        setEditing(false);
      },
      onError,
    }),
  );

  // Inline edits send only the value that changed; the version check catches edits made elsewhere meanwhile.
  const inline = useMutation(orpc.character.setStats.mutationOptions({ onSuccess: onSaved, onError }));
  const ref = { campaignId: sheet.campaignId, characterId: sheet.id, expectedVersion: sheet.version };
  const commitAttr = (a: (typeof ATTRIBUTES)[number], value: number) =>
    inline.mutate({
      ...ref,
      attributes: {
        ...s.attributes,
        [a]: { current: Math.min(value, s.attributes[a].max), max: s.attributes[a].max },
      },
    });
  const editable = sheet.canEdit && !inline.isPending;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const n = (k: string) => Number(f.get(k));
    const scoreOf = (k: string) => ({
      current: Math.min(n(`${k}-current`), n(`${k}-max`)),
      max: n(`${k}-max`),
    });
    save.mutate({
      campaignId: sheet.campaignId,
      characterId: sheet.id,
      expectedVersion: sheet.version,
      attributes: { str: scoreOf('str'), dex: scoreOf('dex'), wil: scoreOf('wil') },
      hp: scoreOf('hp'),
      pips: n('pips'),
      xp: n('xp'),
      level: n('level'),
    });
  }

  const num = (name: string, value: number, max = 30) => (
    <input
      name={name}
      type="number"
      min={0}
      max={max}
      defaultValue={value}
      required
      className="w-14 rounded border border-rule bg-paper px-1 py-0.5 text-center tabular-nums"
    />
  );

  if (editing) {
    return (
      <section>
        <form onSubmit={submit} className="space-y-3 text-sm">
          <h2 className="font-heading text-xl">{t('editScores')}</h2>
          {[...ATTRIBUTES, 'hp' as const].map((k) => {
            const score = k === 'hp' ? s.hp : s.attributes[k];
            return (
              <div key={k} className="flex items-center gap-2">
                <span className="w-10 font-semibold">{tg(k)}</span>
                {num(`${k}-current`, score.current)} / {num(`${k}-max`, score.max)}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              {t('pipsLabel')} {num('pips', s.pips, 1_000_000)}
            </label>
            <label className="flex items-center gap-2">
              {tg('xp')} {num('xp', s.xp, 10_000_000)}
            </label>
            <label className="flex items-center gap-2">
              {tg('level')} {num('level', s.level, 20)}
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" busy={save.isPending}>
              {tc('save')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              {tc('cancel')}
            </Button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-xl font-bold">{t('scores')}</h2>
        {sheet.canEdit ? (
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setEditing(true)}>
            {t('edit')}
          </Button>
        ) : null}
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-[3fr_2fr]">
        <div className="grid grid-cols-3 gap-2">
          {ATTRIBUTES.map((a) => (
            <div key={a} className="space-y-1">
              <ScoreBox
                label={tg(`${a}Long`)}
                current={s.attributes[a].current}
                max={s.attributes[a].max}
                onCommit={editable ? (v) => commitAttr(a, v) : undefined}
              />
              {sheet.canEdit ? (
                <Button
                  variant="secondary"
                  className="w-full px-1 py-1 text-xs"
                  aria-label={t('saveAria', { attr: tg(a) })}
                  busy={saveRoll.isPending && saveRoll.variables?.attribute === a}
                  onClick={() =>
                    saveRoll.mutate({
                      campaignId: sheet.campaignId,
                      characterId: sheet.id,
                      attribute: a,
                      mode: sheet.derived.encumbered ? 'disadvantage' : 'normal',
                    })
                  }
                >
                  {sheet.derived.encumbered ? t('saveRollDisadvantage') : t('saveRoll')}
                </Button>
              ) : null}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <ScoreBox
            label={tg('hp')}
            current={s.hp.current}
            max={s.hp.max}
            onCommit={
              editable
                ? (v) => inline.mutate({ ...ref, hp: { current: Math.min(v, s.hp.max), max: s.hp.max } })
                : undefined
            }
          />
          <ScoreBox
            label={t('pipsLabel')}
            current={s.pips}
            onCommit={editable ? (v) => inline.mutate({ ...ref, pips: v }) : undefined}
          />
          <ScoreBox
            label={tg('level')}
            current={s.level}
            hint={sheet.derived.gritCapacity ? `${tg('grit')} ${sheet.derived.gritCapacity}` : undefined}
          />
          <ScoreBox
            label={tg('xp')}
            current={s.xp}
            onCommit={editable ? (v) => inline.mutate({ ...ref, xp: v }) : undefined}
            hint={sheet.derived.nextLevelXp ? t('nextLevelXp', { xp: sheet.derived.nextLevelXp }) : undefined}
          />
        </div>
      </div>
      {saveRoll.data ? (
        <p className={`mt-3 text-sm ${saveRoll.data.success ? 'text-moss' : 'text-danger'}`} role="status">
          {saveRoll.data.title}: {saveRoll.data.detail}
        </p>
      ) : null}
      {saveRoll.data && !saveRoll.data.success && sheet.canEdit ? (
        <FailedSaveCondition key={saveRoll.data.id} sheet={sheet} onSaved={onSaved} onError={onError} />
      ) : null}
      <p className="mt-2 text-xs text-ink-muted">
        {t('savesHint')} {sheet.canEdit ? t('inlineHint') : null}
      </p>
    </section>
  );
}

/**
 * After a failed save, the condition it usually brings is one click away (PT-007): poor weather → Exhausted, a
 * skunk's musk → Frightened. The GM decides which; nothing is added automatically.
 */
function FailedSaveCondition({
  sheet,
  onSaved,
  onError,
}: {
  sheet: CharacterSheetDto;
  onSaved: (s: CharacterSheetDto) => void;
  onError: (e: unknown) => void;
}) {
  const t = useT(sheetMessages);
  const tg = useT(game);
  const [key, setKey] = useState<(typeof CONDITION_KEYS)[number]>('exhausted');
  const add = useMutation(orpc.character.addEntry.mutationOptions({ onSuccess: onSaved, onError }));
  if (add.isSuccess)
    return (
      <p className="mt-1 text-xs text-ink-muted">{t('conditionAdded', { name: tg(`condition.${key}`) })}</p>
    );
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-2">
        {t('failedSaveAdd')}
        <select
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm"
          value={key}
          onChange={(e) => setKey(e.target.value as (typeof CONDITION_KEYS)[number])}
        >
          {CONDITION_KEYS.filter((c) => c !== 'custom').map((c) => (
            <option key={c} value={c}>
              {tg(`condition.${c}`)}
            </option>
          ))}
        </select>
      </label>
      <Button
        variant="secondary"
        className="px-2 py-1 text-xs"
        busy={add.isPending}
        onClick={() =>
          add.mutate({
            campaignId: sheet.campaignId,
            characterId: sheet.id,
            entry: { kind: 'condition', conditionKey: key },
            slots: [],
          })
        }
      >
        {t('addCondition')}
      </Button>
    </div>
  );
}

function ScoreBox({
  label,
  current,
  max,
  hint,
  onCommit,
}: {
  label: string;
  current: number;
  max?: number;
  hint?: string;
  /** When set, the value can be edited in place: click, type, Enter (Escape cancels). */
  onCommit?: (value: number) => void;
}) {
  const t = useT(sheetMessages);
  const [editing, setEditing] = useState(false);
  const low = max !== undefined && current < max;
  const commit = (raw: string) => {
    setEditing(false);
    const value = Math.max(0, Math.trunc(Number(raw)));
    if (Number.isFinite(value) && value !== current) onCommit?.(value);
  };
  const value = (
    <>
      {current}
      {max !== undefined ? <span className="text-base font-normal text-ink-muted">/{max}</span> : null}
    </>
  );
  return (
    <div className="border border-rule-strong/70 px-2 py-1.5 text-center">
      <div className="truncate font-heading text-xs font-bold tracking-wide text-ink-muted">{label}</div>
      {editing ? (
        <input
          type="number"
          min={0}
          max={max}
          defaultValue={current}
          autoFocus
          aria-label={t('editValue', { label })}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="w-full bg-transparent text-center text-3xl font-medium leading-tight tabular-nums outline-none"
        />
      ) : onCommit ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={t('editValueOf', { label, value: max !== undefined ? `${current}/${max}` : current })}
          className={`w-full cursor-text text-3xl font-medium leading-tight tabular-nums hover:bg-paper-sunken ${low ? 'text-danger' : ''}`}
        >
          {value}
        </button>
      ) : (
        <div className={`text-3xl font-medium leading-tight tabular-nums ${low ? 'text-danger' : ''}`}>
          {value}
        </div>
      )}
      {hint ? <div className="truncate text-[11px] text-ink-muted">{hint}</div> : null}
    </div>
  );
}

function DamageForm({
  armour,
  busy,
  onApply,
}: {
  armour: number;
  busy: boolean;
  onApply: (amount: number, useArmour: boolean) => void;
}) {
  const t = useT(sheetMessages);
  const [amount, setAmount] = useState('');
  const [useArmour, setUseArmour] = useState(true);
  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(amount);
        if (Number.isInteger(n) && n > 0) {
          onApply(n, useArmour);
          setAmount('');
        }
      }}
    >
      <Field label={t('damage')} htmlFor="damage">
        <Input
          id="damage"
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-24"
        />
      </Field>
      <label className="mb-2 flex items-center gap-1 text-sm">
        <input type="checkbox" checked={useArmour} onChange={(e) => setUseArmour(e.target.checked)} />{' '}
        {t('armourToggle', { armour })}
      </label>
      <Button type="submit" busy={busy} disabled={!amount}>
        {t('takeDamage')}
      </Button>
    </form>
  );
}

function RestControls({
  busy,
  hpFull,
  onRest,
}: {
  busy: boolean;
  hpFull: boolean;
  onRest: (kind: 'short' | 'long' | 'full', attribute?: Attribute) => void;
}) {
  const t = useT(sheetMessages);
  const tg = useT(game);
  const [attribute, setAttribute] = useState<Attribute>('str');
  return (
    <div className="mt-4 space-y-2 text-sm">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" busy={busy} onClick={() => onRest('short')} title={t('shortRestHint')}>
          {t('shortRest')}
        </Button>
        <Button
          variant="secondary"
          busy={busy}
          onClick={() => onRest('long', hpFull ? attribute : undefined)}
          title={t('longRestHint')}
        >
          {t('longRest')}
        </Button>
        <Button variant="secondary" busy={busy} onClick={() => onRest('full')} title={t('fullRestHint')}>
          {t('fullRest')}
        </Button>
      </div>
      {hpFull ? (
        <label className="flex items-center gap-2 text-ink-muted">
          {t('hpFullRestore')}
          <select
            value={attribute}
            onChange={(e) => setAttribute(e.target.value as Attribute)}
            className="rounded border border-rule bg-paper px-1 py-0.5 text-ink"
          >
            {ATTRIBUTES.map((a) => (
              <option key={a} value={a}>
                {tg(a)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}

const ADDABLE: ItemTemplateKey[] = [
  'light.torches',
  'ration.rations',
  'light.lantern',
  'light.electric-lantern',
  'weapon.light',
  'weapon.medium',
  'weapon.heavy',
  'weapon.light-ranged',
  'weapon.heavy-ranged',
  'weapon.improvised',
  'ammo.stones',
  'ammo.arrows',
  'armour.light',
  'armour.heavy',
  'spell.generic',
  'gear.generic',
];

type NewEntry = z.input<typeof AddEntryInput>['entry'];

function AddEntry({ busy, onAdd }: { busy: boolean; onAdd: (entry: NewEntry, slots: AnySlotId[]) => void }) {
  const t = useT(sheetMessages);
  const tg = useT(game);
  const [kind, setKind] = useState<'item' | 'condition'>('item');
  const [template, setTemplate] = useState<ItemTemplateKey>('gear.generic');
  const [name, setName] = useState('');
  const [condition, setCondition] = useState<(typeof CONDITION_KEYS)[number]>('exhausted');
  const [conditionNotes, setConditionNotes] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (kind === 'condition') {
      onAdd(
        {
          kind: 'condition',
          conditionKey: condition,
          ...(condition === 'custom' && name.trim() ? { label: name.trim() } : {}),
          ...(condition === 'custom' && conditionNotes.trim() ? { notes: conditionNotes.trim() } : {}),
        },
        [],
      );
      setConditionNotes('');
    } else {
      const { id: _id, slots: _slots, usage: _usage, ...item } = itemFromTemplate(template, 'new', name);
      onAdd(item, []);
    }
    setName('');
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2 border-t border-rule pt-3 text-sm">
      <label className="text-xs text-ink-muted">
        {t('add')}
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as 'item' | 'condition')}
          className="mt-1 block rounded border border-rule bg-paper px-2 py-1 text-sm text-ink"
        >
          <option value="item">{t('item')}</option>
          <option value="condition">{tg('condition')}</option>
        </select>
      </label>
      {kind === 'item' ? (
        <label className="text-xs text-ink-muted">
          {t('type')}
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value as ItemTemplateKey)}
            className="mt-1 block rounded border border-rule bg-paper px-2 py-1 text-sm text-ink"
          >
            {ADDABLE.map((k) => (
              <option key={k} value={k}>
                {ITEM_TEMPLATES[k].name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="text-xs text-ink-muted">
          {tg('condition')}
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as (typeof CONDITION_KEYS)[number])}
            className="mt-1 block rounded border border-rule bg-paper px-2 py-1 text-sm text-ink"
          >
            {CONDITION_KEYS.map((c) => (
              <option key={c} value={c}>
                {tg(`condition.${c}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === 'item' || condition === 'custom' ? (
        <label className="text-xs text-ink-muted">
          {t('name')}
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={kind === 'item' ? 60 : 40}
            placeholder={kind === 'item' ? ITEM_TEMPLATES[template].name : t('customConditionPlaceholder')}
            className="mt-1 w-44"
          />
        </label>
      ) : null}
      {kind === 'condition' && condition === 'custom' ? (
        <label className="text-xs text-ink-muted">
          {t('conditionNotes')}
          <Input
            value={conditionNotes}
            onChange={(e) => setConditionNotes(e.target.value)}
            maxLength={300}
            placeholder={t('conditionNotesPlaceholder')}
            className="mt-1 w-64"
          />
        </label>
      ) : null}
      <Button type="submit" variant="secondary" busy={busy}>
        {t('add')}
      </Button>
      <p className="w-full text-xs text-ink-muted">{t('addHint')}</p>
    </form>
  );
}

function Notes({
  sheet,
  onSaved,
  onError,
}: {
  sheet: CharacterSheetDto;
  onSaved: (s: CharacterSheetDto) => void;
  onError: (e: unknown) => void;
}) {
  const t = useT(sheetMessages);
  const save = useMutation(orpc.character.updateDetails.mutationOptions({ onSuccess: onSaved, onError }));
  const isGm = sheet.gmNotes !== null;
  if (!sheet.canEdit && !sheet.notes) return null;
  return (
    <Card>
      <form
        key={sheet.version}
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save.mutate({
            campaignId: sheet.campaignId,
            characterId: sheet.id,
            expectedVersion: sheet.version,
            notes: String(f.get('notes') ?? ''),
            ...(isGm ? { gmNotes: String(f.get('gmNotes') ?? '') } : {}),
          });
        }}
      >
        <Field label={t('notes')} htmlFor="notes">
          <Textarea
            id="notes"
            name="notes"
            defaultValue={sheet.notes}
            maxLength={5000}
            readOnly={!sheet.canEdit}
          />
        </Field>
        {isGm ? (
          <Field label={t('gmNotes')} htmlFor="gmNotes">
            <Textarea id="gmNotes" name="gmNotes" defaultValue={sheet.gmNotes ?? ''} maxLength={5000} />
          </Field>
        ) : null}
        {sheet.canEdit ? (
          <Button type="submit" variant="secondary" busy={save.isPending}>
            {t('saveNotes')}
          </Button>
        ) : null}
      </form>
    </Card>
  );
}
