'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import {
  ATTRIBUTES,
  CONDITION_KEYS,
  ITEM_TEMPLATES,
  MOUSE_LAYOUT,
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
import { CONDITION_LABEL, InventoryGrid } from './inventory-grid';

const ATTR: Record<Attribute, string> = { str: 'STR', dex: 'DEX', wil: 'WIL' };

function ruleMessage(error: unknown): string {
  if (error instanceof ORPCError && error.code === 'RULE_VIOLATION') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    const messages: Record<string, string> = {
      SLOT_OCCUPIED: 'That slot is taken.',
      INVALID_PAIR: 'A two-slot item needs two adjacent slots (or off paw + body for light armour).',
      GRIT_ONLY_FOR_CONDITIONS: 'Only conditions go in grit.',
      GRIT_SLOT_UNAVAILABLE: 'Not enough grit at this level.',
      ATTRIBUTE_REQUIRED: 'HP is already full: choose an attribute to restore.',
      MOUSE_DEAD: 'This mouse is dead.',
    };
    return (rule && messages[rule]) ?? 'That breaks a rule.';
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT')
    return 'Someone else changed this mouse first. The latest version is loaded.';
  return errorMessage(error);
}

export function CharacterSheet({ campaignId, characterId }: { campaignId: string; characterId: string }) {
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
    setMessage(ruleMessage(error));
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
            layout: MOUSE_LAYOUT,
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
  const add = useMutation(orpc.character.addEntry.mutationOptions(common));
  const damage = useMutation(
    orpc.character.applyDamage.mutationOptions({
      onSuccess: ({ sheet, outcome }) => {
        apply(sheet);
        setSavePrompt(outcome.needsStrSave);
        setMessage(
          outcome.died
            ? `${sheet.name} has died.`
            : `Took ${outcome.hpLost + outcome.strLost} damage${outcome.prevented ? ` (${outcome.prevented} stopped by armour)` : ''}${outcome.strLost ? `, ${outcome.strLost} to STR` : ''}.`,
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
        setMessage(`Rested${roll !== null ? ` (rolled ${roll})` : ''}: restored ${restored}.`);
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

  if (query.isPending) return <p className="text-ink-muted">Loading mouse…</p>;
  if (query.isError) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Mouse not found</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          Back to the campaign
        </Link>
      </Card>
    );
  }
  const sheet = query.data;
  const s = sheet.state;
  const canEdit = sheet.canEdit;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/c/${campaignId}`} className="text-sm text-ink-muted hover:text-ink">
            ← Campaign
          </Link>
          <h1 className="font-display text-4xl leading-tight">{sheet.name}</h1>
          <p className="text-sm text-ink-muted">
            Level {s.level} {sheet.background ?? 'mouse'} · {sheet.birthsign ?? '—'}
            {sheet.disposition ? ` (${sheet.disposition})` : ''} · {sheet.coat ?? ''}
            {sheet.physicalDetail ? ` · ${sheet.physicalDetail}` : ''}
          </p>
          <p className="text-xs text-ink-muted">Played by {sheet.owner.displayName ?? 'the GM'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.status !== 'active' ? <Badge tone="warn">{s.status}</Badge> : null}
          {sheet.derived.encumbered ? <Badge tone="warn">encumbered</Badge> : null}
          {sheet.derived.levelUpAvailable ? <Badge tone="ok">level up available</Badge> : null}
          <span className="flex items-center gap-1 text-xs text-ink-muted" aria-live="polite">
            <span className={`h-2 w-2 rounded-full ${live ? 'bg-moss' : 'bg-warn'}`} aria-hidden />
            {live ? 'Live' : 'Reconnecting…'}
          </span>
        </div>
      </div>

      {message ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm"
        >
          {message}
          <button
            className="text-ink-muted hover:text-ink"
            onClick={() => setMessage(null)}
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      ) : null}

      {sheet.derived.encumbered ? (
        <p className="rounded-[var(--radius-card)] border border-warn px-3 py-2 text-sm text-warn">
          Encumbered: can’t run, and makes all saves with Disadvantage ({sheet.derived.requiredSlots}/
          {sheet.derived.capacity} slots
          {sheet.derived.pipSlots ? `, ${sheet.derived.pipSlots} for pips` : ''}).
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="space-y-5">
          <Scores sheet={sheet} onSaved={apply} onError={onError} />
          {canEdit ? (
            <Card>
              <h2 className="font-display text-xl">Harm and healing</h2>
              <DamageForm
                armour={sheet.derived.armour}
                busy={damage.isPending}
                onApply={(amount, useArmour) => damage.mutate({ ...ref, amount, useArmour })}
              />
              {savePrompt ? (
                <StrSavePrompt
                  campaignId={campaignId}
                  characterId={characterId}
                  str={s.attributes.str.current}
                  disadvantage={sheet.derived.encumbered}
                  busy={strSave.isPending}
                  onResolve={(passed) => strSave.mutate({ ...ref, passed })}
                />
              ) : null}
              <RestControls
                busy={rest.isPending}
                hpFull={s.hp.current === s.hp.max}
                onRest={(kind, attribute) => rest.mutate({ ...ref, kind, attribute })}
              />
            </Card>
          ) : null}
          {sheet.hirelings.length > 0 ? (
            <Card>
              <h2 className="font-display text-xl">Hirelings</h2>
              <ul className="mt-1 list-inside list-disc text-sm">
                {sheet.hirelings.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>

        <div className="space-y-5">
          <Card>
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="font-display text-xl">Inventory</h2>
              <span className="text-xs text-ink-muted">
                {sheet.derived.requiredSlots}/{sheet.derived.capacity} slots · armour {sheet.derived.armour}
              </span>
            </div>
            <InventoryGrid
              inventory={s.inventory}
              level={s.level}
              canEdit={canEdit}
              onMove={(entryId, to) => move.mutate({ ...ref, entryId, to })}
              onUsage={(entryId, delta) => delta !== 0 && usage.mutate({ ...ref, entryId, delta })}
              onRemove={(entryId) => remove.mutate({ ...ref, entryId })}
              onRejected={setMessage}
            />
            {canEdit ? (
              <AddEntry busy={add.isPending} onAdd={(entry, slots) => add.mutate({ ...ref, entry, slots })} />
            ) : null}
          </Card>
          <Notes sheet={sheet} onSaved={apply} onError={onError} />
          {canEdit ? (
            <div className="flex justify-end">
              <Button
                variant="danger"
                busy={del.isPending}
                onClick={() => confirm(`Delete ${sheet.name}? This cannot be undone.`) && del.mutate(ref)}
              >
                Delete mouse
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
      <Card>
        <form onSubmit={submit} className="space-y-3 text-sm">
          <h2 className="font-display text-xl">Edit scores</h2>
          {[...ATTRIBUTES, 'hp' as const].map((k) => {
            const score = k === 'hp' ? s.hp : s.attributes[k];
            return (
              <div key={k} className="flex items-center gap-2">
                <span className="w-10 font-semibold">{k === 'hp' ? 'HP' : ATTR[k]}</span>
                {num(`${k}-current`, score.current)} / {num(`${k}-max`, score.max)}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">Pips {num('pips', s.pips, 1_000_000)}</label>
            <label className="flex items-center gap-2">XP {num('xp', s.xp, 10_000_000)}</label>
            <label className="flex items-center gap-2">Level {num('level', s.level, 20)}</label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" busy={save.isPending}>
              Save
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl">Scores</h2>
        {sheet.canEdit ? (
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : null}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {ATTRIBUTES.map((a) => (
          <div key={a} className="space-y-1">
            <ScoreBox label={ATTR[a]} current={s.attributes[a].current} max={s.attributes[a].max} />
            {sheet.canEdit ? (
              <Button
                variant="ghost"
                className="w-full px-1 py-0.5 text-xs"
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
                Save{sheet.derived.encumbered ? ' (dis.)' : ''}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      {saveRoll.data ? (
        <p className={`mt-2 text-sm ${saveRoll.data.success ? 'text-moss' : 'text-danger'}`} role="status">
          {saveRoll.data.title}: {saveRoll.data.detail}
        </p>
      ) : null}
      <div className="mt-2 grid grid-cols-3 gap-2">
        <ScoreBox label="HP" current={s.hp.current} max={s.hp.max} />
        <ScoreBox label="Pips" current={s.pips} />
        <ScoreBox
          label="XP"
          current={s.xp}
          hint={sheet.derived.nextLevelXp ? `next ${sheet.derived.nextLevelXp}` : undefined}
        />
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        Saves: d20 equal to or under the attribute. Rolled by the server and shown in the campaign log.
      </p>
    </Card>
  );
}

function ScoreBox({
  label,
  current,
  max,
  hint,
}: {
  label: string;
  current: number;
  max?: number;
  hint?: string;
}) {
  const low = max !== undefined && current < max;
  return (
    <div className="rounded-[var(--radius-card)] border border-rule p-2 text-center">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{label}</div>
      <div className={`font-display text-2xl tabular-nums ${low ? 'text-danger' : ''}`}>
        {current}
        {max !== undefined ? <span className="text-base text-ink-muted">/{max}</span> : null}
      </div>
      {hint ? <div className="text-[10px] text-ink-muted">{hint}</div> : null}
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
      <Field label="Damage" htmlFor="damage">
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
        <input type="checkbox" checked={useArmour} onChange={(e) => setUseArmour(e.target.checked)} /> armour
        ({armour})
      </label>
      <Button type="submit" busy={busy} disabled={!amount}>
        Take damage
      </Button>
    </form>
  );
}

function StrSavePrompt({
  campaignId,
  characterId,
  str,
  disadvantage,
  busy,
  onResolve,
}: {
  campaignId: string;
  characterId: string;
  str: number;
  disadvantage: boolean;
  busy: boolean;
  onResolve: (passed: boolean) => void;
}) {
  // Rolled on the server and written to the shared log, so the table sees the same result.
  const roll = useMutation(orpc.play.rollSave.mutationOptions());
  const result = roll.data
    ? { rolls: roll.data.detail?.split(' vs ')[0] ?? '', success: roll.data.success }
    : null;
  return (
    <div
      className="mt-3 rounded-[var(--radius-card)] border border-danger p-3 text-sm"
      role="alertdialog"
      aria-label="STR save"
    >
      <p className="font-medium">
        STR damage taken — make a STR save (d20 ≤ {str}
        {disadvantage ? ', with Disadvantage' : ''}). On a failure: Injured and incapacitated.
      </p>
      {result ? (
        <p className="mt-2">
          Rolled {result.rolls} → <strong>{result.success ? 'passed' : 'failed'}</strong>
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {result ? (
          <Button busy={busy} onClick={() => onResolve(result.success)}>
            Apply result
          </Button>
        ) : (
          <Button
            variant="secondary"
            busy={roll.isPending}
            onClick={() =>
              roll.mutate({
                campaignId,
                characterId,
                attribute: 'str',
                mode: disadvantage ? 'disadvantage' : 'normal',
                label: 'after STR damage',
              })
            }
          >
            Roll for me
          </Button>
        )}
        <Button variant="ghost" busy={busy} onClick={() => onResolve(true)}>
          I rolled: passed
        </Button>
        <Button variant="ghost" busy={busy} onClick={() => onResolve(false)}>
          I rolled: failed
        </Button>
      </div>
    </div>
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
  const [attribute, setAttribute] = useState<Attribute>('str');
  return (
    <div className="mt-4 space-y-2 text-sm">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" busy={busy} onClick={() => onRest('short')} title="1 Turn: d6+1 HP">
          Short rest
        </Button>
        <Button
          variant="secondary"
          busy={busy}
          onClick={() => onRest('long', hpFull ? attribute : undefined)}
          title="1 Watch: all HP, or d6 to an attribute if HP is full"
        >
          Long rest
        </Button>
        <Button
          variant="secondary"
          busy={busy}
          onClick={() => onRest('full')}
          title="A week in safety: restore attributes"
        >
          Full rest
        </Button>
      </div>
      {hpFull ? (
        <label className="flex items-center gap-2 text-ink-muted">
          HP is full — a long rest restores d6 to
          <select
            value={attribute}
            onChange={(e) => setAttribute(e.target.value as Attribute)}
            className="rounded border border-rule bg-paper px-1 py-0.5 text-ink"
          >
            {ATTRIBUTES.map((a) => (
              <option key={a} value={a}>
                {ATTR[a]}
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
  const [kind, setKind] = useState<'item' | 'condition'>('item');
  const [template, setTemplate] = useState<ItemTemplateKey>('gear.generic');
  const [name, setName] = useState('');
  const [condition, setCondition] = useState<(typeof CONDITION_KEYS)[number]>('exhausted');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (kind === 'condition') {
      onAdd(
        {
          kind: 'condition',
          conditionKey: condition,
          ...(condition === 'custom' && name.trim() ? { label: name.trim() } : {}),
        },
        [],
      );
    } else {
      const { id: _id, slots: _slots, usage: _usage, ...item } = itemFromTemplate(template, 'new', name);
      onAdd(item, []);
    }
    setName('');
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2 border-t border-rule pt-3 text-sm">
      <label className="text-xs text-ink-muted">
        Add
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as 'item' | 'condition')}
          className="mt-1 block rounded border border-rule bg-paper px-2 py-1 text-sm text-ink"
        >
          <option value="item">Item</option>
          <option value="condition">Condition</option>
        </select>
      </label>
      {kind === 'item' ? (
        <label className="text-xs text-ink-muted">
          Type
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
          Condition
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as (typeof CONDITION_KEYS)[number])}
            className="mt-1 block rounded border border-rule bg-paper px-2 py-1 text-sm text-ink"
          >
            {CONDITION_KEYS.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABEL[c] ?? c}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === 'item' || condition === 'custom' ? (
        <label className="text-xs text-ink-muted">
          Name
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={kind === 'item' ? 60 : 40}
            placeholder={kind === 'item' ? ITEM_TEMPLATES[template].name : 'Phobia (spiders)'}
            className="mt-1 w-44"
          />
        </label>
      ) : null}
      <Button type="submit" variant="secondary" busy={busy}>
        Add
      </Button>
      <p className="w-full text-xs text-ink-muted">
        New things go to the first free slot (pack first). If nothing is free they are carried without a slot.
      </p>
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
        <Field label="Notes" htmlFor="notes">
          <Textarea
            id="notes"
            name="notes"
            defaultValue={sheet.notes}
            maxLength={5000}
            readOnly={!sheet.canEdit}
          />
        </Field>
        {isGm ? (
          <Field label="GM notes (only GMs see these)" htmlFor="gmNotes">
            <Textarea id="gmNotes" name="gmNotes" defaultValue={sheet.gmNotes ?? ''} maxLength={5000} />
          </Field>
        ) : null}
        {sheet.canEdit ? (
          <Button type="submit" variant="secondary" busy={save.isPending}>
            Save notes
          </Button>
        ) : null}
      </form>
    </Card>
  );
}
