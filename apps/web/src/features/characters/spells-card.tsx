'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { remainingUsage, srd, type ItemEntry } from '@mausritter/rules';
import type { CastResultDto, CharacterSheetDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { Badge, Button, Card } from '@/shared/ui';
import { SavePrompt } from './save-prompt';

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
  if (!slot) return 'carried';
  if (PAWS.has(slot)) return 'in paw';
  return slot.startsWith('pack') ? 'in pack' : 'on body';
};

/** Spells on the sheet (docs/rules/magic.md): cast with power, miscast WIL save, recharge, add or roll loot. */
export function SpellsCard({ sheet, campaignId, characterId, onSheet, onError, onMessage }: Props) {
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
        onMessage(input.passed ? 'WIL save passed.' : 'WIL save failed: Drained.');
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
      <h2 className="font-display text-xl">Spells</h2>
      {spells.length === 0 ? (
        <p className="mt-1 text-sm text-ink-muted">
          No spell tablets. Spells are usually found in deep and dangerous places.
        </p>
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
                aria-label={`Spell: ${s.name}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-lg">{s.name}</span>
                  <Badge tone={inPaw ? 'ok' : 'neutral'}>{where(s)}</Badge>
                  <span
                    className="text-xs text-ink-muted"
                    aria-label={`${left} of ${s.maxUsage} charges left`}
                  >
                    {left === 0 ? 'depleted' : `${left}/${s.maxUsage} charges left`}
                  </span>
                </div>
                {info ? (
                  <dl className="mt-1 space-y-1 text-sm">
                    <div>
                      <dt className="sr-only">Effect</dt>
                      <dd>{info.effect}</dd>
                    </div>
                    <div className="text-xs text-ink-muted">
                      <dt className="inline font-semibold">Recharge: </dt>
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
                        Cast…
                      </Button>
                    ) : null}
                    {left > 0 && !inPaw ? (
                      <span className="text-xs text-ink-muted">Hold it in a paw to cast it.</span>
                    ) : null}
                    {s.usage > 0 ? (
                      <Button
                        variant="ghost"
                        className="px-3 py-1 text-xs"
                        busy={recharge.isPending}
                        title={info ? `Recharge: ${info.recharge}` : undefined}
                        onClick={() => recharge.mutate({ ...ref, entryId: s.id })}
                      >
                        Recharged (requirement met)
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
                    Miscast: took {result.outcome.wilLost} WIL damage. On a failure: Drained.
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
  const [power, setPower] = useState(1);
  const [physical, setPhysical] = useState(false);
  const [dice, setDice] = useState<string[]>([]);
  const values = Array.from({ length: power }, (_, i) => Number(dice[i]));
  const diceValid = values.every((d) => Number.isInteger(d) && d >= 1 && d <= 6);
  return (
    <form
      className="mt-3 space-y-3 rounded-[var(--radius-card)] bg-paper-sunken p-3 text-sm"
      aria-label={`Cast ${spellName}`}
      onSubmit={(e) => {
        e.preventDefault();
        onCast(power, physical ? values : undefined);
      }}
    >
      <fieldset>
        <legend className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Power (d6 to roll)
        </legend>
        <div className="mt-1 flex gap-1" role="radiogroup">
          {Array.from({ length: max }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={power === p}
              aria-label={`Power ${p}`}
              onClick={() => setPower(p)}
              className={`h-9 w-9 rounded-[var(--radius-card)] border ${power === p ? 'border-accent bg-accent text-on-accent' : 'border-rule'}`}
            >
              {p}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-muted">
          Each 4–6 marks a charge. Each 6 is a miscast: d6 WIL damage, then a WIL save.
        </p>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="sr-only">Dice</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="dice" checked={!physical} onChange={() => setPhysical(false)} /> Roll for
          me (shared in the log)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="dice" checked={physical} onChange={() => setPhysical(true)} /> I rolled
          physical dice
        </label>
        {physical ? (
          <div className="flex gap-1 pl-6">
            {Array.from({ length: power }, (_, i) => (
              <input
                key={i}
                aria-label={`Die ${i + 1}`}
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
        Cast {spellName}
      </Button>
    </form>
  );
}

function CastResult({ outcome, recharge }: { outcome: Outcome; recharge: string | null }) {
  return (
    <div
      className="mt-3 space-y-1 rounded-[var(--radius-card)] border border-accent p-3 text-sm"
      role="status"
    >
      <p>
        Rolled <strong>{outcome.dice.join(', ')}</strong> · sum <strong>{outcome.sum}</strong> ·{' '}
        {outcome.marked ? `${outcome.marked} charge${outcome.marked > 1 ? 's' : ''} used` : 'no charge used'}
      </p>
      {outcome.effect ? <p className="font-medium">{outcome.effect}</p> : null}
      {outcome.sixes ? (
        <p className="text-danger">
          Miscast ({outcome.sixes} × 6): {outcome.wilLost} WIL damage ({outcome.wilDamageDice.join(', ')}).
          {outcome.drained ? ' WIL is 0: Drained.' : ''}
        </p>
      ) : null}
      {outcome.depleted ? (
        <p className="text-warn">The spell is depleted.{recharge ? ` To recharge it: ${recharge}` : ''}</p>
      ) : null}
    </div>
  );
}

function AddSpell({ campaignId, characterId, onSheet, onError, onMessage }: Omit<Props, 'sheet'>) {
  const [choice, setChoice] = useState<string>('roll');
  const add = useMutation(
    orpc.character.addSpell.mutationOptions({
      onSuccess: ({ sheet, spell, roll }) => {
        onSheet(sheet);
        onMessage(roll !== null ? `Rolled ${roll} on 2d8: ${spell.name}.` : `Added ${spell.name}.`);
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
        Add a spell
        <select
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
        >
          <option value="roll">Roll as loot (2d8)</option>
          {srd.SPELLS.entries.map((e) => (
            <option key={e.value.key} value={e.value.key}>
              {e.value.name}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" variant="secondary" busy={add.isPending}>
        Add spell
      </Button>
    </form>
  );
}
