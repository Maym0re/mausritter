'use client';

import { useId, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import { bankFee, selflessXp } from '@mausritter/rules';
import type { PipEntryDto, PurseDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, Field, Input } from '@/shared/ui';
import { useLocale, useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { purse as purseMessages } from '@/i18n/messages/purse';

type T = Translator<typeof purseMessages>;
type Action = 'earn' | 'spend' | 'give' | 'selfless' | 'bank';
const ACTIONS: Action[] = ['earn', 'spend', 'give', 'selfless', 'bank'];
const PAGE = 10;

const selectClass =
  'w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none';

function purseError(t: T, error: unknown) {
  if (error instanceof ORPCError && error.code === 'PURSE_RULE') {
    const data = error.data as { rule: 'NOT_ENOUGH_PIPS'; needed?: number; have?: number };
    return t(`error.${data.rule}`, { needed: data.needed ?? 0, have: data.have ?? 0 });
  }
  return errorMessage(error);
}

function describe(t: T, e: PipEntryDto) {
  const name = e.otherName ?? t('someone');
  return t(`kind.${e.kind}`, { name, bank: e.bankLabel ?? '', fee: e.fee, xp: e.xp });
}

/**
 * The pip purse (docs/rules/purse.md): what the mouse carries, what it has banked, and the ledger of every change.
 * Its player and GMs record earning, spending, gifts, community spending and bank visits; everyone may read it.
 */
export function PurseCard({ campaignId, characterId }: { campaignId: string; characterId: string }) {
  const t = useT(purseMessages);
  const locale = useLocale();
  const queryClient = useQueryClient();
  const ledger = useInfiniteQuery(
    orpc.purse.get.infiniteOptions({
      input: (before: number | undefined) => ({ campaignId, characterId, limit: PAGE, before }),
      initialPageParam: undefined as number | undefined,
      getNextPageParam: (last: PurseDto) => (last.hasMore ? last.entries.at(-1)?.id : undefined),
    }),
  );
  const done = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.purse.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.character.key() });
  };

  if (ledger.isPending) return null;
  if (ledger.isError) return <ErrorText>{errorMessage(ledger.error)}</ErrorText>;
  const first = ledger.data.pages[0]!;
  const entries = ledger.data.pages.flatMap((p) => p.entries);

  return (
    <Card>
      <section aria-label={t('title')}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-xl">{t('title')}</h2>
          <span className="font-display text-2xl tabular-nums">{t('carried', { pips: first.pips })}</span>
        </div>
        <p className="text-xs text-ink-muted">{t('slotsNote')}</p>

        {first.canEdit ? (
          <PurseForm campaignId={campaignId} characterId={characterId} purse={first} onDone={done} />
        ) : null}

        <h3 className="mt-4 font-heading text-base">{t('banks')}</h3>
        {first.accounts.length ? (
          <ul className="mt-1 text-sm">
            {first.accounts.map((a) => (
              <li key={a.id} className="flex justify-between border-b border-rule py-1">
                <span>{a.label}</span>
                <span className="tabular-nums">{a.pips}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">{t('noBanks')}</p>
        )}

        <h3 className="mt-4 font-heading text-base">{t('history')}</h3>
        {entries.length ? (
          <ol aria-label={t('history')} className="mt-1 divide-y divide-rule text-sm">
            {entries.map((e) => (
              <li key={e.id} className="flex items-start gap-3 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block">{describe(t, e)}</span>
                  <span className="block text-xs text-ink-muted">
                    {new Date(e.at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
                    {e.actorName ? ` · ${t('by', { name: e.actorName })}` : ''}
                    {e.note ? ` · ${e.note}` : ''}
                  </span>
                </span>
                <span
                  className={`shrink-0 tabular-nums font-semibold ${e.delta > 0 ? 'text-moss' : e.delta < 0 ? 'text-danger' : ''}`}
                >
                  {e.delta > 0 ? `+${e.delta}` : e.delta}
                </span>
                <span className="w-12 shrink-0 text-right tabular-nums text-ink-muted">{e.purseAfter}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-ink-muted">{t('empty')}</p>
        )}
        {ledger.hasNextPage ? (
          <Button
            variant="ghost"
            className="mt-2 px-2 py-1 text-xs"
            busy={ledger.isFetchingNextPage}
            onClick={() => void ledger.fetchNextPage()}
          >
            {t('more')}
          </Button>
        ) : null}
      </section>
    </Card>
  );
}

function PurseForm({
  campaignId,
  characterId,
  purse,
  onDone,
}: {
  campaignId: string;
  characterId: string;
  purse: PurseDto;
  onDone: () => void;
}) {
  const t = useT(purseMessages);
  const id = useId();
  const [action, setAction] = useState<Action>('earn');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [to, setTo] = useState('');
  const [bankMode, setBankMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [settlementId, setSettlementId] = useState('');
  const [accountId, setAccountId] = useState('');
  const ref = { campaignId, characterId };
  const characters = useQuery({
    ...orpc.character.list.queryOptions({ input: { campaignId } }),
    enabled: action === 'give',
  });
  const map = useQuery({
    ...orpc.map.get.queryOptions({ input: { campaignId } }),
    enabled: action === 'bank',
  });
  const n = Number(amount);
  const valid = Number.isInteger(n) && n > 0;

  const run = useMutation({
    mutationFn: async () => {
      switch (action) {
        case 'earn':
        case 'spend':
          return orpc.purse.earnSpend.call({ ...ref, kind: action, amount: n, note });
        case 'give':
          return orpc.purse.give.call({ ...ref, toCharacterId: to, amount: n, note });
        case 'selfless':
          return orpc.purse.selfless.call({ ...ref, amount: n, note });
        case 'bank':
          return bankMode === 'deposit'
            ? orpc.purse.deposit.call({ ...ref, settlementId, amount: n })
            : orpc.purse.withdraw.call({ ...ref, accountId, amount: n });
      }
    },
    onSuccess: () => {
      setAmount('');
      setNote('');
      onDone();
    },
  });

  const ready =
    valid &&
    (action !== 'give' || to) &&
    (action !== 'bank' || (bankMode === 'deposit' ? settlementId : accountId));
  const others = (characters.data ?? []).filter((c) => c.id !== characterId);
  const settlements = map.data?.settlements ?? [];

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) run.mutate();
      }}
    >
      <div
        role="radiogroup"
        aria-label={t('action')}
        className="flex flex-wrap rounded-[var(--radius-card)] border border-rule"
      >
        {ACTIONS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={action === a}
            onClick={() => setAction(a)}
            className={`px-3 py-1.5 text-sm ${action === a ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'}`}
          >
            {t(`action.${a}`)}
          </button>
        ))}
      </div>

      {action === 'bank' ? (
        <div role="radiogroup" aria-label={t('action.bank')} className="flex gap-3 text-sm">
          {(['deposit', 'withdraw'] as const).map((m) => (
            <label key={m} className="flex items-center gap-1">
              <input
                type="radio"
                name={`${id}-bank`}
                checked={bankMode === m}
                onChange={() => setBankMode(m)}
              />
              {t(m)}
            </label>
          ))}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('amount')} htmlFor={`${id}-amount`}>
          <Input
            id={`${id}-amount`}
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        {action === 'give' ? (
          <Field label={t('to')} htmlFor={`${id}-to`}>
            <select
              id={`${id}-to`}
              className={selectClass}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            >
              <option value="">{t('pick')}</option>
              {others.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        ) : action === 'bank' && bankMode === 'deposit' ? (
          <Field label={t('settlement')} htmlFor={`${id}-settlement`}>
            <select
              id={`${id}-settlement`}
              className={selectClass}
              value={settlementId}
              onChange={(e) => setSettlementId(e.target.value)}
            >
              <option value="">{settlements.length ? t('pick') : t('noSettlements')}</option>
              {settlements.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        ) : action === 'bank' ? (
          <Field label={t('account')} htmlFor={`${id}-account`}>
            <select
              id={`${id}-account`}
              className={selectClass}
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              <option value="">{purse.accounts.length ? t('pick') : t('noBanks')}</option>
              {purse.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} ({a.pips})
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label={t('note')} htmlFor={`${id}-note`}>
            <Input
              id={`${id}-note`}
              value={note}
              maxLength={200}
              placeholder={t('notePlaceholder')}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        )}
      </div>
      {action === 'give' ? (
        <Field label={t('note')} htmlFor={`${id}-note2`}>
          <Input id={`${id}-note2`} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </Field>
      ) : null}
      {action === 'selfless' ? (
        <p className="text-xs text-ink-muted">
          {t('selflessHint')} {valid ? <strong>{t('selflessXp', { xp: selflessXp(n) })}</strong> : null}
        </p>
      ) : null}
      {action === 'bank' && bankMode === 'withdraw' && valid ? (
        <p className="text-xs text-ink-muted">{t('feePreview', { fee: bankFee(n), get: n - bankFee(n) })}</p>
      ) : null}
      <ErrorText>{run.error ? purseError(t, run.error) : null}</ErrorText>
      <Button type="submit" disabled={!ready} busy={run.isPending}>
        {t('save')}
      </Button>
    </form>
  );
}
