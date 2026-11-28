'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { remainingUsage, srd, type ItemEntry } from '@mausritter/rules';
import type { CastResultDto, CharacterSheetDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { Badge, Button, Card } from '@/shared/ui';
import { SavePrompt } from './save-prompt';
import { useT } from '@/i18n/client';
import { characters } from '@/i18n/messages/characters';
import { game } from '@/i18n/messages/game';

type Outcome = CastResultDto['outcome'];
type Props = {
  sheet: CharacterSheetDto;
  campaignId: string;
  characterId: string;
  onSheet: (sheet: CharacterSheetDto) => void;
  onError: (error: unknown) => void;
  onMessage: (message: string) => void;
};

const PAWS = new Set(['mainPaw', 'offPaw']);
const where = (e: ItemEntry) => {
  const slot = e.slots[0];
  if (!slot) return 'where.carried';
  if (PAWS.has(slot)) return 'where.paw';
  return slot.startsWith('pack') ? 'where.pack' : 'where.body';
};

/** Spells on the sheet (docs/rules/magic.md): cast with power, miscast WIL save, recharge, add or roll loot. */
export function SpellsCard({ sheet, campaignId, characterId, onSheet, onError, onMessage }: Props) {
  const t = useT(characters);
  const tg = useT(game);
  const ref = { campaignId, characterId };
  const spells = sheet.state.inventory.entries.filter(
    (e): e is ItemEntry => e.kind === 'item' && e.category === 'spell',
  );
  const [casting, setCasting] = useState<string | null>(null);
  const [result, setResult] = useState<{ entryId: string; outcome: Outcome } | null>(null);
  const [wilSave, setWilSave] = useState(false);

  const cast = useMutation(
    orpc.character.castSpell.mutationOptions({
      onSuccess: ({ sheet: next, outcome }, input) => {
        onSheet(next);
        setCasting(null);
        setResult({ entryId: input.entryId, outcome });
        setWilSave(outcome.needsWilSave);
      },
      onError,
    }),
  );
  const miscast = useMutation(
    orpc.character.resolveMiscast.mutationOptions({
      onSuccess: (next, input) => {
        onSheet(next);
        onMessage(input.passed ? t('miscastPassed') : t('miscastFailed'));
      },
      onError,
      onSettled: () => setWilSave(false),
    }),
  );
  const recharge = useMutation(
    orpc.character.rechargeSpell.mutationOptions({
      onSuccess: (next) => {
        onSheet(next);
        setResult(null);
      },
      onError,
    }),
  );

  if (!sheet.canEdit && spells.length === 0) return null;

  return (
    <Card>
      <h2 className="font-heading text-xl">{tg('spells')}</h2>
      {spells.length === 0 ? (
        <p className="mt-1 text-sm text-ink-muted">{t('noSpells')}</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {spells.map((s) => {
            const info = s.spellKey ? srd.SPELLS_BY_KEY.get(s.spellKey) : undefined;
            const left = remainingUsage(s);
            const inPaw = s.slots.some((slot) => PAWS.has(slot));
            return (
              <li
                key={s.id}
                className="rounded-[var(--radius-card)] border border-rule p-3"
                aria-label={t('spellAria', { name: s.name })}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading text-lg">{s.name}</span>
                  <Badge tone={inPaw ? 'ok' : 'neutral'}>{t(where(s))}</Badge>
                  <span
                    className="text-xs text-ink-muted"
                    aria-label={t('chargesLeftAria', { left, max: s.maxUsage })}
                  >
                    {left === 0 ? t('depleted') : t('chargesLeft', { left, max: s.maxUsage })}
                  </span>
                </div>
                {info ? (
                  <dl className="mt-1 space-y-1 text-sm">
                    <div>
                      <dt className="sr-only">{t('effect')}</dt>
                      <dd>{info.effect}</dd>
                    </div>
                    <div className="text-xs text-ink-muted">
                      <dt className="inline font-semibold">{t('rechargeLabel')} </dt>
                      <dd className="inline">{info.recharge}</dd>
                    </div>
                  </dl>
                ) : null}

                {sheet.canEdit ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {left > 0 && inPaw ? (
                      <Button
                        variant="secondary"
                        className="px-3 py-1 text-xs"
                        onClick={() => setCasting(casting === s.id ? null : s.id)}
                      >
                        {t('castOpen')}
                      </Button>
                    ) : null}
                    {left > 0 && !inPaw ? (
                      <span className="text-xs text-ink-muted">{t('holdToCast')}</span>
                    ) : null}
                    {s.usage > 0 ? (
                      <Button
                        variant="ghost"
                        className="px-3 py-1 text-xs"
                        busy={recharge.isPending}
                        title={info ? t('rechargeTitle', { text: info.recharge }) : undefined}
                        onClick={() => recharge.mutate({ ...ref, entryId: s.id })}
                      >
                        {t('recharged')}
                      </Button>
                    ) : null}
                  </div>
                ) : null}

                {casting === s.id ? (
                  <CastForm
                    spellName={s.name}
                    max={left}
                    busy={cast.isPending}
                    onCast={(power, dice) =>
                      cast.mutate({ ...ref, entryId: s.id, power, ...(dice ? { dice } : {}) })
                    }
                  />
                ) : null}

                {result?.entryId === s.id ? (
                  <CastResult outcome={result.outcome} recharge={info?.recharge ?? null} />
                ) : null}
                {result?.entryId === s.id && wilSave ? (
                  <SavePrompt
                    campaignId={campaignId}
                    characterId={characterId}
                    attribute="wil"
                    score={sheet.state.attributes.wil.current}
                    disadvantage={sheet.derived.encumbered}
                    label="after a miscast"
                    busy={miscast.isPending}
                    onResolve={(passed) => miscast.mutate({ ...ref, passed })}
                  >
                    {t('miscastPrompt', { wilLost: result.outcome.wilLost })}
                  </SavePrompt>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {sheet.canEdit ? (
        <AddSpell
          campaignId={campaignId}
          characterId={characterId}
          onSheet={onSheet}
          onError={onError}
          onMessage={onMessage}
        />
      ) : null}
    </Card>
  );
}

function CastForm({
  spellName,
  max,
  busy,
  onCast,
}: {
  spellName: string;
  max: number;
  busy: boolean;
  onCast: (power: number, dice?: number[]) => void;
}) {
  const t = useT(characters);
  const [power, setPower] = useState(1);
  const [physical, setPhysical] = useState(false);
  const [dice, setDice] = useState<string[]>([]);
  const values = Array.from({ length: power }, (_, i) => Number(dice[i]));
  const diceValid = values.every((d) => Number.isInteger(d) && d >= 1 && d <= 6);
  return (
    <form
      className="mt-3 space-y-3 rounded-[var(--radius-card)] bg-paper-sunken p-3 text-sm"
      aria-label={t('castSpell', { name: spellName })}
      onSubmit={(e) => {
        e.preventDefault();
        onCast(power, physical ? values : undefined);
      }}
    >
      <fieldset>
        <legend className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('power')}</legend>
        <div className="mt-1 flex gap-1" role="radiogroup">
          {Array.from({ length: max }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={power === p}
              aria-label={t('powerN', { power: p })}
              onClick={() => setPower(p)}
              className={`h-9 w-9 rounded-[var(--radius-card)] border ${power === p ? 'border-accent bg-accent text-on-accent' : 'border-rule'}`}
            >
              {p}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-muted">{t('powerHint')}</p>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="sr-only">{t('dice')}</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="dice" checked={!physical} onChange={() => setPhysical(false)} />{' '}
          {t('rollForMe')}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="dice" checked={physical} onChange={() => setPhysical(true)} />{' '}
          {t('physicalDice')}
        </label>
        {physical ? (
          <div className="flex gap-1 pl-6">
            {Array.from({ length: power }, (_, i) => (
              <input
                key={i}
                aria-label={t('dieN', { n: i + 1 })}
                type="number"
                inputMode="numeric"
                min={1}
                max={6}
                value={dice[i] ?? ''}
                onChange={(e) => setDice((d) => Object.assign([...d], { [i]: e.target.value }))}
                className="w-12 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-center"
              />
            ))}
          </div>
        ) : null}
      </fieldset>
      <Button type="submit" busy={busy} disabled={physical && !diceValid}>
        {t('castSpell', { name: spellName })}
      </Button>
    </form>
  );
}

function CastResult({ outcome, recharge }: { outcome: Outcome; recharge: string | null }) {
  const t = useT(characters);
  return (
    <div
      className="mt-3 space-y-1 rounded-[var(--radius-card)] border border-accent p-3 text-sm"
      role="status"
    >
      <p>
        {t('rolled')} <strong>{outcome.dice.join(', ')}</strong> · {t('sum')} <strong>{outcome.sum}</strong> ·{' '}
        {outcome.marked ? t('chargesUsed', { count: outcome.marked }) : t('noChargeUsed')}
      </p>
      {outcome.effect ? <p className="font-medium">{outcome.effect}</p> : null}
      {outcome.sixes ? (
        <p className="text-danger">
          {t('miscastResult', {
            sixes: outcome.sixes,
            wilLost: outcome.wilLost,
            dice: outcome.wilDamageDice.join(', '),
          })}
          {outcome.drained ? ` ${t('wilZeroDrained')}` : ''}
        </p>
      ) : null}
      {outcome.depleted ? (
        <p className="text-warn">
          {t('spellDepleted')}
          {recharge ? ` ${t('toRecharge', { text: recharge })}` : ''}
        </p>
      ) : null}
    </div>
  );
}

function AddSpell({ campaignId, characterId, onSheet, onError, onMessage }: Omit<Props, 'sheet'>) {
  const t = useT(characters);
  const [choice, setChoice] = useState<string>('roll');
  const add = useMutation(
    orpc.character.addSpell.mutationOptions({
      onSuccess: ({ sheet, spell, roll }) => {
        onSheet(sheet);
        onMessage(
          roll !== null
            ? t('spellRolled', { roll, name: spell.name })
            : t('spellAdded', { name: spell.name }),
        );
      },
      onError,
    }),
  );
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-2 border-t border-rule pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate({ campaignId, characterId, spellKey: choice === 'roll' ? null : choice });
      }}
    >
      <label className="text-xs text-ink-muted">
        {t('addASpell')}
        <select
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
        >
          <option value="roll">{t('rollAsLoot')}</option>
          {srd.SPELLS.entries.map((e) => (
            <option key={e.value.key} value={e.value.key}>
              {e.value.name}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" variant="secondary" busy={add.isPending}>
        {t('addSpell')}
      </Button>
    </form>
  );
}
