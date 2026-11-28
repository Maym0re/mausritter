'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { srd } from '@mausritter/rules';
import type { CharacterSheetDto, CharacterSummaryDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { characters } from '@/i18n/messages/characters';
import { game } from '@/i18n/messages/game';

type Creature = NonNullable<CharacterSheetDto['creature']>;

/** Morale (GEN-3 / SRD "Morale"): a WIL save for this creature, rolled hidden for the GM. */
function MoraleButton({ campaignId, characterId }: { campaignId: string; characterId: string }) {
  const t = useT(characters);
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
        {t('morale')}
      </Button>
      {morale.data ? (
        <span
          role="status"
          className={`text-xs font-medium ${morale.data.success ? 'text-moss' : 'text-danger'}`}
        >
          {t('moraleShort', {
            used: morale.data.used,
            target: morale.data.target,
            result: morale.data.success ? t('holds') : t('fleesOrSurrenders'),
          })}
        </span>
      ) : null}
    </span>
  );
}

/** The creature's stat-block extras, for its sheet (BEAST-1…3). */
export function CreaturePanel({ sheet, campaignId }: { sheet: CharacterSheetDto; campaignId: string }) {
  const t = useT(characters);
  const c = sheet.creature as Creature;
  return (
    <Card>
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="font-heading text-xl">{c.kind}</h2>
        {c.warband ? <Badge tone="warn">{t('warbandScale')}</Badge> : null}
        {c.key ? (
          <Link href={`/rules/creatures#${c.key}`} className="text-xs text-accent underline">
            {t('bestiaryLower')}
          </Link>
        ) : null}
      </div>
      <CreatureFacts creature={c} />
      <div className="mt-2">
        <MoraleButton campaignId={campaignId} characterId={sheet.id} />
      </div>
      <p className="mt-2 text-xs text-ink-muted">{t('gmOnlySheet')}</p>
    </Card>
  );
}

function CreatureFacts({ creature: c }: { creature: Creature }) {
  const t = useT(characters);
  return (
    <dl className="mt-1 space-y-0.5 text-sm">
      <div>
        <dt className="inline font-semibold">{t('armourLabel')} </dt>
        <dd className="inline">{c.armour}</dd>
      </div>
      {c.attacks ? (
        <div>
          <dt className="inline font-semibold">{t('attacksLabel')} </dt>
          <dd className="inline">{c.attacks}</dd>
        </div>
      ) : null}
      {c.critical ? (
        <div>
          <dt className="inline font-semibold">{t('criticalLabel')} </dt>
          <dd className="inline">{c.critical}</dd>
        </div>
      ) : null}
      {c.abilities.map((a) => (
        <dd key={a}>{a}</dd>
      ))}
      {c.wants ? (
        <div>
          <dt className="inline font-semibold">{t('wantsLabel')} </dt>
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
  const t = useT(characters);
  const tg = useT(game);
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
        <h2 className="font-heading text-xl">{tg('creatures')}</h2>
        <Link href="/rules/creatures" className="text-xs text-accent underline">
          {t('bestiary')}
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
                <Link href={`/c/${campaignId}/m/${m.id}`} className="font-heading text-lg hover:text-accent">
                  {m.name}
                </Link>
                {m.status !== 'active' ? <Badge tone="warn">{tg(`status.${m.status}`)}</Badge> : null}
              </div>
              <p className="text-sm tabular-nums">
                {tg('hp')} {m.hp.current}/{m.hp.max} · {tg('str')} {m.attributes.str.current} · {tg('dex')}{' '}
                {m.attributes.dex.current} · {tg('wil')} {m.attributes.wil.current} · {t('armour')}{' '}
                {m.creature.armour}
              </p>
              {m.creature.attacks ? (
                <p className="text-xs text-ink-muted">{t('attacksLine', { attacks: m.creature.attacks })}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <QuickDamage campaignId={campaignId} characterId={m.id} />
                <MoraleButton campaignId={campaignId} characterId={m.id} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">{t('noCreatures')}</p>
      )}
      <form
        className="mt-3 flex flex-wrap items-end gap-2 border-t border-rule pt-3 text-sm"
        aria-label={t('addACreature')}
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ campaignId, creatureKey: key, rollVariant });
        }}
      >
        <label className="text-xs text-ink-muted">
          {t('addACreature')}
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
          {t('rollVariant')}
        </label>
        <Button type="submit" variant="secondary" busy={create.isPending}>
          {t('add')}
        </Button>
      </form>
      <CustomCreature campaignId={campaignId} />
      <ErrorText>{create.error ? errorMessage(create.error) : null}</ErrorText>
    </Card>
  );
}

function CustomCreature({ campaignId }: { campaignId: string }) {
  const t = useT(characters);
  const tg = useT(game);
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
      <summary className="cursor-pointer text-accent">{t('makeUpCreature')}</summary>
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        aria-label={t('customCreature')}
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
          {t('kind')}
          <input
            value={form.kind}
            maxLength={60}
            required
            onChange={(e) => setForm({ ...form, kind: e.target.value })}
            className="mt-1 block w-36 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm text-ink"
          />
        </label>
        {num('hp', tg('hp'), 100)}
        {num('str', tg('str'), 30)}
        {num('dex', tg('dex'), 30)}
        {num('wil', tg('wil'), 30)}
        {num('armour', t('armour'), 5)}
        <label className="text-xs text-ink-muted">
          {t('attacks')}
          <input
            value={form.attacks}
            maxLength={200}
            onChange={(e) => setForm({ ...form, attacks: e.target.value })}
            className="mt-1 block w-40 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm text-ink"
          />
        </label>
        <Button type="submit" variant="secondary" busy={create.isPending} disabled={!form.kind.trim()}>
          {t('add')}
        </Button>
      </form>
      <ErrorText>{create.error ? errorMessage(create.error) : null}</ErrorText>
    </details>
  );
}
