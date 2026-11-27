'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ATTRIBUTES,
  ITEM_TEMPLATES,
  STARTING_WEAPON_KEYS,
  bonusRuleFor,
  cryptoRng,
  finalizeMouse,
  highestAttribute,
  rerollDetail,
  rollMouseDraft,
  type Attribute,
  type MouseDraft,
  type StartingWeaponKey,
} from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, Field, Input, PageTitle } from '@/shared/ui';

const ATTR_LABEL: Record<Attribute, string> = { str: 'STR', dex: 'DEX', wil: 'WIL' };
const SWAPS: Array<readonly [Attribute, Attribute] | null> = [
  null,
  ['str', 'dex'],
  ['str', 'wil'],
  ['dex', 'wil'],
];
const WEAPON_SUGGESTIONS: Record<StartingWeaponKey, string> = {
  'weapon.light': 'Dagger',
  'weapon.medium': 'Sword',
  'weapon.heavy': 'Spear',
  'weapon.light-ranged': 'Sling',
  'weapon.heavy-ranged': 'Bow',
  'weapon.improvised': 'Stout twig',
};

/** SRD "Make a mouse" as one screen: everything rolled up front, every step re-rollable or adjustable. */
export function CreateMouse({ campaignId }: { campaignId: string }) {
  const rng = useMemo(() => cryptoRng(), []);
  // Roll only in the browser: rolling during server rendering would not match the client (hydration).
  const [draft, setDraft] = useState<MouseDraft | null>(null);
  useEffect(() => setDraft(rollMouseDraft(rng)), [rng]);
  if (!draft) return <p className="text-ink-muted">Rolling dice…</p>;
  return <CreateMouseForm campaignId={campaignId} draft={draft} setDraft={setDraft} rng={rng} />;
}

function CreateMouseForm({
  campaignId,
  draft,
  setDraft,
  rng,
}: {
  campaignId: string;
  draft: MouseDraft;
  setDraft: (d: MouseDraft) => void;
  rng: ReturnType<typeof cryptoRng>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [swap, setSwap] = useState(0);
  const [weapon, setWeapon] = useState<StartingWeaponKey>('weapon.light');
  const [weaponName, setWeaponName] = useState(WEAPON_SUGGESTIONS['weapon.light']);
  const [bonusItem, setBonusItem] = useState<'A' | 'B'>('A');

  const values = {
    str: draft.attributes.str.value,
    dex: draft.attributes.dex.value,
    wil: draft.attributes.wil.value,
  };
  const bonusRule = bonusRuleFor(highestAttribute(values));
  const swapped = (a: Attribute) => {
    const pair = SWAPS[swap];
    if (!pair) return values[a];
    if (a === pair[0]) return values[pair[1]];
    if (a === pair[1]) return values[pair[0]];
    return values[a];
  };

  const create = useMutation(
    orpc.character.create.mutationOptions({
      onSuccess: async (sheet) => {
        await queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
        router.push(`/c/${campaignId}/m/${sheet.id}`);
      },
    }),
  );

  function submit() {
    const mouse = finalizeMouse(draft, { name, swap: SWAPS[swap], weapon, weaponName, bonusItem }, () =>
      crypto.randomUUID(),
    );
    create.mutate({
      campaignId,
      name: mouse.name,
      background: mouse.background,
      birthsign: mouse.birthsign,
      disposition: mouse.disposition,
      coat: mouse.coat,
      physicalDetail: mouse.physicalDetail,
      state: mouse.state,
      hirelings: [...mouse.hirelings],
    });
  }

  return (
    <div className="space-y-5">
      <PageTitle
        aside={
          <Button variant="secondary" onClick={() => setDraft(rollMouseDraft(rng))}>
            Reroll everything
          </Button>
        }
      >
        Make a mouse
      </PageTitle>

      <Card>
        <h2 className="font-display text-xl">1 · Attributes</h2>
        <p className="mt-1 text-sm text-ink-muted">
          3d6, keep the two highest, in order. You may swap any two.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          {ATTRIBUTES.map((a) => (
            <div key={a} className="rounded-[var(--radius-card)] border border-rule p-3 text-center">
              <div className="text-xs font-semibold tracking-wide text-ink-muted">{ATTR_LABEL[a]}</div>
              <div className="font-display text-3xl tabular-nums">{swapped(a)}</div>
              <div className="text-xs text-ink-muted">dice {draft.attributes[a].dice.join(' · ')}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-muted">Swap:</span>
          {SWAPS.map((pair, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={swap === i}
              onClick={() => setSwap(i)}
              className={`rounded-full border px-3 py-1 ${swap === i ? 'border-accent text-accent' : 'border-rule text-ink-muted hover:text-ink'}`}
            >
              {pair ? `${ATTR_LABEL[pair[0]]} ↔ ${ATTR_LABEL[pair[1]]}` : 'No swap'}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-xl">2 · HP, pips and background</h2>
        <p className="mt-2">
          <strong>HP {draft.hp}</strong> · <strong>{draft.pips} pips</strong> →{' '}
          <span className="font-display text-xl">{draft.background.name}</span>
        </p>
        <p className="text-sm text-ink-muted">
          Items: {draft.background.itemA}; {draft.background.itemB}
        </p>
        {draft.bonus ? (
          <div className="mt-3 rounded-[var(--radius-card)] border border-warn p-3 text-sm">
            <p>
              Your highest attribute is {highestAttribute(values)} — a second background roll:{' '}
              <strong>{draft.bonus.background.name}</strong>.{' '}
              {bonusRule === 'both' ? 'You take both items.' : 'Choose one item:'}
            </p>
            {bonusRule === 'choose-one' ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {(['A', 'B'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={bonusItem === k}
                    onClick={() => setBonusItem(k)}
                    className={`rounded-full border px-3 py-1 ${bonusItem === k ? 'border-accent text-accent' : 'border-rule'}`}
                  >
                    {k === 'A' ? draft.bonus!.background.itemA : draft.bonus!.background.itemB}
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-ink-muted">
                {draft.bonus.background.itemA}; {draft.bonus.background.itemB}
              </p>
            )}
          </div>
        ) : null}
      </Card>

      <Card>
        <h2 className="font-display text-xl">3 · Weapon</h2>
        <p className="mt-1 text-sm text-ink-muted">You also start with torches and rations.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Weapon class" htmlFor="weapon">
            <select
              id="weapon"
              value={weapon}
              onChange={(e) => {
                const key = e.target.value as StartingWeaponKey;
                setWeapon(key);
                setWeaponName(WEAPON_SUGGESTIONS[key]);
              }}
              className="w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm"
            >
              {STARTING_WEAPON_KEYS.map((k) => (
                <option key={k} value={k}>
                  {ITEM_TEMPLATES[k].name} ({ITEM_TEMPLATES[k].damage}
                  {ITEM_TEMPLATES[k].size === 2 ? ', two slots' : ''})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Call it" htmlFor="weapon-name">
            <Input
              id="weapon-name"
              value={weaponName}
              maxLength={60}
              onChange={(e) => setWeaponName(e.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-xl">4 · Details</h2>
        <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
          <Detail label="Birthsign" onReroll={() => setDraft(rerollDetail(draft, rng, 'birthsign'))}>
            {draft.birthsign.value.sign} — {draft.birthsign.value.disposition}
          </Detail>
          <Detail label="Coat" onReroll={() => setDraft(rerollDetail(draft, rng, 'coat'))}>
            {draft.coat.color.value}, {draft.coat.pattern.value.toLowerCase()}
          </Detail>
          <Detail label="Detail" onReroll={() => setDraft(rerollDetail(draft, rng, 'physicalDetail'))}>
            {draft.physicalDetail.value}
          </Detail>
        </dl>
        <div className="mt-4 max-w-sm">
          <Field label="Name" htmlFor="mouse-name" hint="Something fit for a brave mouse.">
            <Input
              id="mouse-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={submit} busy={create.isPending} disabled={!name.trim()}>
          Create mouse
        </Button>
        <Link href={`/c/${campaignId}`} className="text-sm text-ink-muted hover:text-ink">
          Cancel
        </Link>
        <ErrorText>{create.isError ? errorMessage(create.error) : null}</ErrorText>
      </div>
    </div>
  );
}

function Detail({
  label,
  children,
  onReroll,
}: {
  label: string;
  children: React.ReactNode;
  onReroll: () => void;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-rule p-3">
      <dt className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-ink-muted">
        {label}
        <button
          type="button"
          onClick={onReroll}
          className="-my-1.5 -mr-2 min-h-7 px-2 normal-case text-accent hover:underline"
          aria-label={`Reroll ${label}`}
        >
          reroll
        </button>
      </dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
