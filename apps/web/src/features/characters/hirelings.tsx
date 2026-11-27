'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HIRELING_LAYOUT, MOUSE_LAYOUT, RECRUIT_COST, srd, type SlotLayout } from '@mausritter/rules';
import type { CharacterSheetDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { Badge, Button, Card } from '@/shared/ui';

/** HIRE-3: hirelings have 6 slots (two paw, two body, two pack). */
export function layoutForKind(kind: CharacterSheetDto['kind']): SlotLayout {
  return kind === 'hireling' ? HIRELING_LAYOUT : MOUSE_LAYOUT;
}

type Handlers = {
  sheet: CharacterSheetDto;
  campaignId: string;
  onSheet: (sheet: CharacterSheetDto) => void;
  onError: (error: unknown) => void;
  onMessage: (message: string) => void;
};

/** On a mouse's sheet: hirelings from the background, recruited hirelings, and recruiting (HIRE-1). */
export function EmployerHirelingsCard({ sheet, campaignId, onSheet, onError, onMessage }: Handlers) {
  const queryClient = useQueryClient();
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  const hired = (party.data ?? []).filter((c) => c.employerId === sheet.id);
  const recruit = useMutation(
    orpc.character.recruitHirelings.mutationOptions({
      onSuccess: ({ employer, outcome }) => {
        onSheet(employer);
        void queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
        const how =
          outcome.method === 'pay'
            ? `Paid ${outcome.paid}p to ask around.`
            : `WIL save${outcome.saveRoll !== null ? ` (rolled ${outcome.saveRoll})` : ''}: ${outcome.success ? 'passed' : 'failed'}.`;
        onMessage(
          outcome.success
            ? `${how} ${outcome.available} looking for work; hired ${outcome.hired.length}${outcome.hired.length ? `: ${outcome.hired.map((h) => h.name).join(', ')}` : ''}.`
            : `${how} No ${outcome.typeName.toLowerCase()} is looking for work today.`,
        );
      },
      onError,
    }),
  );

  if (!sheet.canEdit && hired.length === 0 && sheet.hirelings.length === 0) return null;
  return (
    <Card>
      <h2 className="font-display text-xl">Hirelings</h2>
      {hired.length ? (
        <ul className="mt-2 divide-y divide-rule">
          {hired.map((h) => (
            <li key={h.id}>
              <Link
                href={`/c/${campaignId}/m/${h.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2 hover:text-accent"
              >
                <span>
                  <span className="font-medium">{h.name}</span>
                  <span className="text-sm text-ink-muted">
                    {' '}
                    · {h.hireling?.typeName} · {h.hireling?.wage}p/day
                  </span>
                </span>
                <span className="flex items-center gap-1.5 text-xs tabular-nums text-ink-muted">
                  HP {h.hp.current}/{h.hp.max} · STR {h.attributes.str.current} · WIL{' '}
                  {h.attributes.wil.current}
                  {h.status !== 'active' ? <Badge tone="warn">{h.status}</Badge> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {sheet.hirelings.length ? (
        <div className="mt-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">From the background</p>
          <ul className="list-inside list-disc">
            {sheet.hirelings.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {sheet.canEdit ? (
        <RecruitForm
          pips={sheet.state.pips}
          wil={sheet.state.attributes.wil.current}
          busy={recruit.isPending}
          onRecruit={(input) => recruit.mutate({ campaignId, characterId: sheet.id, ...input })}
        />
      ) : null}
    </Card>
  );
}

type RecruitInput = { type: string; method: 'pay' | 'save'; physicalSave?: boolean; want: number };

function RecruitForm({
  pips,
  wil,
  busy,
  onRecruit,
}: {
  pips: number;
  wil: number;
  busy: boolean;
  onRecruit: (input: RecruitInput) => void;
}) {
  const [type, setType] = useState(srd.HIRELING_TYPES[0]!.key);
  const [want, setWant] = useState(1);
  const [how, setHow] = useState<'pay' | 'roll' | 'passed' | 'failed'>(pips >= RECRUIT_COST ? 'pay' : 'roll');
  const chosen = srd.HIRELING_TYPES.find((t) => t.key === type)!;
  return (
    <form
      className="mt-4 space-y-3 border-t border-rule pt-3 text-sm"
      aria-label="Recruit hirelings"
      onSubmit={(e) => {
        e.preventDefault();
        onRecruit({
          type,
          want,
          method: how === 'pay' ? 'pay' : 'save',
          ...(how === 'passed' || how === 'failed' ? { physicalSave: how === 'passed' } : {}),
        });
      }}
    >
      <p className="text-ink-muted">
        Spend a day in a settlement asking around. Smaller settlements may not have skilled mice; your GM
        decides what is on offer.
      </p>
      <div className="flex flex-wrap gap-3">
        <label className="text-xs text-ink-muted">
          Hireling
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
          >
            {srd.HIRELING_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name} · {t.number} · {t.wage}p/day
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-muted">
          Hire up to
          <select
            value={want}
            onChange={(e) => setWant(Number(e.target.value))}
            className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Find them by</legend>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="recruit-how"
            checked={how === 'pay'}
            disabled={pips < RECRUIT_COST}
            onChange={() => setHow('pay')}
          />{' '}
          Paying {RECRUIT_COST}p
          {pips < RECRUIT_COST ? <span className="text-xs text-ink-muted">(you have {pips}p)</span> : null}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="recruit-how" checked={how === 'roll'} onChange={() => setHow('roll')} /> A
          WIL save (d20 ≤ {wil}), rolled for me
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="recruit-how"
            checked={how === 'passed'}
            onChange={() => setHow('passed')}
          />{' '}
          A WIL save I rolled: passed
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="recruit-how"
            checked={how === 'failed'}
            onChange={() => setHow('failed')}
          />{' '}
          A WIL save I rolled: failed
        </label>
      </fieldset>
      <Button type="submit" variant="secondary" busy={busy}>
        Recruit {chosen.name.toLowerCase()}
      </Button>
    </form>
  );
}

/** On a hireling's sheet: employer, wages (HIRE-4), share of treasure (HIRE-6) and morale (HIRE-5). */
export function HirelingCard({ sheet, campaignId, onSheet, onError, onMessage }: Handlers) {
  const queryClient = useQueryClient();
  const ref = { campaignId, characterId: sheet.id };
  const [days, setDays] = useState('1');
  const [share, setShare] = useState('');
  const [advantage, setAdvantage] = useState(false);
  const after = (message: string) => (r: { hireling: CharacterSheetDto }) => {
    onSheet(r.hireling);
    if (sheet.employer)
      void queryClient.invalidateQueries({
        queryKey: orpc.character.get.key({ input: { campaignId, characterId: sheet.employer.id } }),
      });
    onMessage(message);
  };
  const wages = useMutation(orpc.character.payWages.mutationOptions({ onError }));
  const give = useMutation(orpc.character.giveShare.mutationOptions({ onError }));
  const morale = useMutation(orpc.play.rollSave.mutationOptions({ onError }));
  const info = sheet.hireling;

  return (
    <Card>
      <h2 className="font-display text-xl">Hireling</h2>
      <p className="mt-1 text-sm">
        {info?.typeName ?? 'Hireling'} · {info?.wage ?? 0}p per day ·{' '}
        {sheet.employer ? (
          <>
            hired by{' '}
            <Link href={`/c/${campaignId}/m/${sheet.employer.id}`} className="text-accent underline">
              {sheet.employer.name}
            </Link>
          </>
        ) : (
          'no employer'
        )}
      </p>

      {sheet.canEdit && sheet.employer ? (
        <div className="mt-3 space-y-3 text-sm">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(days);
              wages.mutate(
                { ...ref, days: n },
                { onSuccess: (r) => after(`Paid ${r.paid}p in wages for ${n} day${n > 1 ? 's' : ''}.`)(r) },
              );
            }}
          >
            <label className="text-xs text-ink-muted">
              Pay wages for
              <input
                aria-label="Days of wages"
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="mt-1 block w-20 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
              />
            </label>
            <span className="pb-2 text-xs text-ink-muted">
              days = {(Number(days) || 0) * (info?.wage ?? 0)}p
            </span>
            <Button type="submit" variant="secondary" busy={wages.isPending} disabled={!(Number(days) >= 1)}>
              Pay wages
            </Button>
          </form>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              give.mutate(
                { ...ref, pips: Number(share) },
                {
                  onSuccess: (r) => {
                    setShare('');
                    after(
                      `Gave a ${r.paid}p share${r.xp ? `: +${r.xp} XP` : ' (not above the daily wage, so no XP)'}.`,
                    )(r);
                  },
                },
              );
            }}
          >
            <label className="text-xs text-ink-muted">
              Share of treasure (pips)
              <input
                aria-label="Share in pips"
                type="number"
                min={1}
                value={share}
                onChange={(e) => setShare(e.target.value)}
                className="mt-1 block w-24 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
              />
            </label>
            <Button type="submit" variant="secondary" busy={give.isPending} disabled={!(Number(share) >= 1)}>
              Give share
            </Button>
          </form>
          <p className="text-xs text-ink-muted">
            Paid by {sheet.employer.name}. 1 XP per pip above the daily wage; hirelings level up like mice.
          </p>
        </div>
      ) : null}

      <div className="mt-4 border-t border-rule pt-3 text-sm">
        <p className="text-ink-muted">
          Morale: when stressed, unpaid or unfed, or asked to do something more dangerous than agreed, a
          hireling makes a WIL save or flees.
        </p>
        {sheet.canEdit ? (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={advantage} onChange={(e) => setAdvantage(e.target.checked)} />{' '}
              Well paid or loyal (Advantage)
            </label>
            <Button
              variant="secondary"
              className="px-3 py-1 text-xs"
              busy={morale.isPending}
              onClick={() =>
                morale.mutate({
                  ...ref,
                  attribute: 'wil',
                  mode: advantage ? 'advantage' : 'normal',
                  label: 'morale',
                })
              }
            >
              Morale check
            </Button>
          </div>
        ) : null}
        {morale.data ? (
          <p
            role="status"
            className={`mt-2 font-medium ${morale.data.success ? 'text-moss' : 'text-danger'}`}
          >
            Rolled {morale.data.used} vs WIL {morale.data.target}:{' '}
            {morale.data.success ? 'stays' : 'flees or surrenders'}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
