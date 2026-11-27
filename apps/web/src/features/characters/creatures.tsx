'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { srd } from '@mausritter/rules';
import type { CharacterSheetDto, CharacterSummaryDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText } from '@/shared/ui';

type Creature = NonNullable<CharacterSheetDto['creature']>;

/** Morale (GEN-3 / SRD "Morale"): a WIL save for this creature, rolled hidden for the GM. */
function MoraleButton({ campaignId, characterId }: { campaignId: string; characterId: string }) {
  const morale = useMutation(orpc.play.rollSave.mutationOptions());
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        variant="ghost"
        className="px-2 py-1 text-xs"
        busy={morale.isPending}
        onClick={() =>
          morale.mutate({ campaignId, characterId, attribute: 'wil', mode: 'normal', label: 'morale' })
        }
      >
        Morale
      </Button>
      {morale.data ? (
        <span
          role="status"
          className={`text-xs font-medium ${morale.data.success ? 'text-moss' : 'text-danger'}`}
        >
          {morale.data.used} vs {morale.data.target}: {morale.data.success ? 'holds' : 'flees or surrenders'}
        </span>
      ) : null}
    </span>
  );
}

/** The creature's stat-block extras, for its sheet (BEAST-1…3). */
export function CreaturePanel({ sheet, campaignId }: { sheet: CharacterSheetDto; campaignId: string }) {
  const c = sheet.creature as Creature;
  return (
    <Card>
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="font-display text-xl">{c.kind}</h2>
        {c.warband ? <Badge tone="warn">warband scale</Badge> : null}
        {c.key ? (
          <Link href={`/rules/creatures#${c.key}`} className="text-xs text-accent underline">
            bestiary
          </Link>
        ) : null}
      </div>
      <CreatureFacts creature={c} />
      <div className="mt-2">
        <MoraleButton campaignId={campaignId} characterId={sheet.id} />
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        Only GMs see this sheet. Its rolls and changes are logged for GMs only.
      </p>
    </Card>
  );
}

function CreatureFacts({ creature: c }: { creature: Creature }) {
  return (
    <dl className="mt-1 space-y-0.5 text-sm">
      <div>
        <dt className="inline font-semibold">Armour: </dt>
        <dd className="inline">{c.armour}</dd>
      </div>
      {c.attacks ? (
        <div>
          <dt className="inline font-semibold">Attacks: </dt>
          <dd className="inline">{c.attacks}</dd>
        </div>
      ) : null}
      {c.critical ? (
        <div>
          <dt className="inline font-semibold">Critical damage: </dt>
          <dd className="inline">{c.critical}</dd>
        </div>
      ) : null}
      {c.abilities.map((a) => (
        <dd key={a}>{a}</dd>
      ))}
      {c.wants ? (
        <div>
          <dt className="inline font-semibold">Wants </dt>
          <dd className="inline">{c.wants}</dd>
        </div>
      ) : null}
      {c.variant ? (
        <div>
          <dt className="inline font-semibold">{c.variant.title}: </dt>
          <dd className="inline">
            {c.variant.name ? `${c.variant.name} — ` : ''}
            {c.variant.text}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

/** GM table screen: the creatures in play, with quick damage and morale, and a form to add more. */
export function CreaturesCard({
  campaignId,
  QuickDamage,
}: {
  campaignId: string;
  QuickDamage: (props: { campaignId: string; characterId: string }) => React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  const creatures = (party.data ?? []).filter(
    (c): c is CharacterSummaryDto & { creature: Creature } => c.kind === 'npc' && !!c.creature,
  );
  const [key, setKey] = useState<string>('rat');
  const [rollVariant, setRollVariant] = useState(true);
  const create = useMutation(
    orpc.character.createCreature.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: orpc.character.list.key() }),
    }),
  );
  return (
    <Card>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl">Creatures</h2>
        <Link href="/rules/creatures" className="text-xs text-accent underline">
          Bestiary
        </Link>
      </div>
      {creatures.length ? (
        <ul className="space-y-3">
          {creatures.map((m) => (
            <li
              key={m.id}
              aria-label={m.name}
              className="rounded-[var(--radius-card)] border border-rule p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <Link href={`/c/${campaignId}/m/${m.id}`} className="font-display text-lg hover:text-accent">
                  {m.name}
                </Link>
                {m.status !== 'active' ? <Badge tone="warn">{m.status}</Badge> : null}
              </div>
              <p className="text-sm tabular-nums">
                HP {m.hp.current}/{m.hp.max} · STR {m.attributes.str.current} · DEX {m.attributes.dex.current}{' '}
                · WIL {m.attributes.wil.current} · Armour {m.creature.armour}
              </p>
              {m.creature.attacks ? (
                <p className="text-xs text-ink-muted">Attacks: {m.creature.attacks}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <QuickDamage campaignId={campaignId} characterId={m.id} />
                <MoraleButton campaignId={campaignId} characterId={m.id} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">No creatures in play.</p>
      )}
      <form
        className="mt-3 flex flex-wrap items-end gap-2 border-t border-rule pt-3 text-sm"
        aria-label="Add a creature"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ campaignId, creatureKey: key, rollVariant });
        }}
      >
        <label className="text-xs text-ink-muted">
          Add a creature
          <select
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
          >
            {srd.CREATURES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 pb-2 text-xs">
          <input type="checkbox" checked={rollVariant} onChange={(e) => setRollVariant(e.target.checked)} />{' '}
          Roll its variant (d6)
        </label>
        <Button type="submit" variant="secondary" busy={create.isPending}>
          Add
        </Button>
      </form>
      <CustomCreature campaignId={campaignId} />
      <ErrorText>{create.error ? errorMessage(create.error) : null}</ErrorText>
    </Card>
  );
}

function CustomCreature({ campaignId }: { campaignId: string }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ kind: '', hp: 4, str: 10, dex: 10, wil: 10, armour: 0, attacks: '' });
  const create = useMutation(
    orpc.character.createCreature.mutationOptions({
      onSuccess: () => {
        setForm({ ...form, kind: '' });
        void queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
      },
    }),
  );
  const num = (k: 'hp' | 'str' | 'dex' | 'wil' | 'armour', label: string, max: number) => (
    <label className="text-xs text-ink-muted">
      {label}
      <input
        type="number"
        min={k === 'armour' ? 0 : 1}
        max={max}
        value={form[k]}
        onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })}
        className="mt-1 block w-16 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm text-ink"
      />
    </label>
  );
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-accent">Make up a creature</summary>
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        aria-label="Custom creature"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({
            campaignId,
            creatureKey: null,
            custom: { ...form, kind: form.kind.trim(), attacks: form.attacks.trim() || undefined },
          });
        }}
      >
        <label className="text-xs text-ink-muted">
          Kind
          <input
            value={form.kind}
            maxLength={60}
            required
            onChange={(e) => setForm({ ...form, kind: e.target.value })}
            className="mt-1 block w-36 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm text-ink"
          />
        </label>
        {num('hp', 'HP', 100)}
        {num('str', 'STR', 30)}
        {num('dex', 'DEX', 30)}
        {num('wil', 'WIL', 30)}
        {num('armour', 'Armour', 5)}
        <label className="text-xs text-ink-muted">
          Attacks
          <input
            value={form.attacks}
            maxLength={200}
            onChange={(e) => setForm({ ...form, attacks: e.target.value })}
            className="mt-1 block w-40 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm text-ink"
          />
        </label>
        <Button type="submit" variant="secondary" busy={create.isPending} disabled={!form.kind.trim()}>
          Add
        </Button>
      </form>
      <ErrorText>{create.error ? errorMessage(create.error) : null}</ErrorText>
    </details>
  );
}
