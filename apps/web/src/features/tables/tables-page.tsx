'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { CustomTableDto } from '@mausritter/contracts';
import {
  CUSTOM_TABLE_DICE,
  CUSTOM_TABLE_KINDS,
  ENCOUNTER_HINTS,
  placeholderFor,
  resizeEntries,
  type CustomTableDie,
  type CustomTableKind,
} from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, Field, Input, PageTitle } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { common } from '@/i18n/messages/common';
import { tools } from '@/i18n/messages/tools';

type T = Translator<typeof tools>;

const HINT_KEY = {
  common: 'hint.common',
  uncommon: 'hint.uncommon',
  'dangerous or weird': 'hint.dangerous',
} as const satisfies Record<(typeof ENCOUNTER_HINTS)[number], string>;

/** The rules package decides when a face gets a hint (TABLE-2); the wording comes from the bundle. */
function entryPlaceholder(t: T, kind: CustomTableKind, die: CustomTableDie, face: number) {
  if (!placeholderFor(kind, die, face)) return '';
  if (kind === 'rumour') return t('rumourPlaceholder');
  const hint = ENCOUNTER_HINTS[face - 1];
  return hint ? t('encounterPlaceholder', { hint: t(HINT_KEY[hint]) }) : '';
}

function tableError(t: T, error: unknown) {
  if (error instanceof ORPCError && error.code === 'TABLE_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'TOO_MANY_TABLES') return t('tooManyTables');
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT') return t('changedElsewhere');
  return errorMessage(error);
}

/** Custom roll tables (docs/rules/tables.md): the GM's own d4–d20 tables, rolled into the log. */
export function TablesPage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const isGm = campaign.data?.role === 'gm';
  const tables = useQuery({ ...orpc.tables.list.queryOptions({ input: { campaignId } }), enabled: isGm });
  useCampaignEvents(campaignId);
  const t = useT(tools);
  const tc = useT(common);

  if (campaign.isPending) return <p className="text-ink-muted">{tc('loading')}</p>;
  if (!isGm) {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('tablesGmOnly')}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          {tc('backToCampaign')}
        </Link>
      </Card>
    );
  }
  return (
    <div className="space-y-5">
      <PageTitle>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data!.name}
        </Link>{' '}
        · {t('rollTables')}
      </PageTitle>
      <NewTable campaignId={campaignId} />
      {tables.data?.length ? (
        <ul className="space-y-3" aria-label={t('tablesList')}>
          {tables.data.map((table) => (
            <li key={`${table.id}:${table.version}`}>
              <TableEditor campaignId={campaignId} table={table} />
            </li>
          ))}
        </ul>
      ) : tables.isSuccess ? (
        <p className="text-sm text-ink-muted">{t('noTables')}</p>
      ) : null}
    </div>
  );
}

function NewTable({ campaignId }: { campaignId: string }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CustomTableKind>('encounter');
  const [die, setDie] = useState<CustomTableDie>('d6');
  const t = useT(tools);
  const create = useMutation(
    orpc.tables.create.mutationOptions({
      onSuccess: () => {
        setName('');
        void queryClient.invalidateQueries({ queryKey: orpc.tables.list.key() });
      },
    }),
  );
  return (
    <Card>
      <form
        className="flex flex-wrap items-end gap-3"
        aria-label={t('newTable')}
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ campaignId, name: name.trim(), kind, die });
        }}
      >
        <div className="min-w-48 flex-1">
          <Field label={t('newTable')} htmlFor="table-name">
            <Input
              id="table-name"
              value={name}
              maxLength={80}
              required
              placeholder={t('tableNamePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
        <label className="text-xs text-ink-muted">
          {t('kind')}
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as CustomTableKind)}
            className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-2 text-sm text-ink"
          >
            {CUSTOM_TABLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`kind.${k}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-muted">
          {t('die')}
          <select
            value={die}
            onChange={(e) => setDie(e.target.value as CustomTableDie)}
            className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-2 text-sm text-ink"
          >
            {CUSTOM_TABLE_DICE.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" busy={create.isPending} disabled={!name.trim()}>
          {t('createTable')}
        </Button>
      </form>
      <ErrorText>{create.error ? tableError(t, create.error) : null}</ErrorText>
    </Card>
  );
}

function TableEditor({ campaignId, table }: { campaignId: string; table: CustomTableDto }) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.tables.list.key() });
  const [name, setName] = useState(table.name);
  const [die, setDie] = useState<CustomTableDie>(table.die);
  const [entries, setEntries] = useState(table.entries);
  const save = useMutation(orpc.tables.update.mutationOptions({ onSuccess: refresh, onError: refresh }));
  const del = useMutation(orpc.tables.delete.mutationOptions({ onSuccess: refresh }));
  const roll = useMutation(orpc.tables.roll.mutationOptions());
  const t = useT(tools);
  const tc = useT(common);
  const dirty =
    name !== table.name ||
    die !== table.die ||
    entries.some((e, i) => e !== table.entries[i]) ||
    entries.length !== table.entries.length;

  return (
    <Card>
      <article aria-label={table.name} className="space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <Field label={t(`kind.${table.kind}`)} htmlFor={`name-${table.id}`}>
              <Input
                id={`name-${table.id}`}
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
          <label className="text-xs text-ink-muted">
            {t('die')}
            <select
              value={die}
              onChange={(e) => {
                const next = e.target.value as CustomTableDie;
                setDie(next);
                setEntries(resizeEntries(entries, next));
              }}
              className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-2 text-sm text-ink"
            >
              {CUSTOM_TABLE_DICE.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ol className="space-y-1.5">
          {entries.map((entry, i) => (
            <li key={i} className="flex items-center gap-2 text-sm">
              <span className="w-6 text-right font-semibold tabular-nums">{i + 1}</span>
              <Input
                aria-label={t('entryLabel', { name: table.name, n: i + 1 })}
                value={entry}
                maxLength={200}
                placeholder={entryPlaceholder(t, table.kind, die, i + 1)}
                onChange={(e) => setEntries(entries.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            busy={save.isPending}
            disabled={!dirty || !name.trim()}
            onClick={() =>
              save.mutate({
                campaignId,
                tableId: table.id,
                expectedVersion: table.version,
                name: name.trim(),
                die,
                entries,
              })
            }
          >
            {tc('save')}
          </Button>
          <Button
            variant="secondary"
            busy={roll.isPending}
            disabled={dirty}
            onClick={() => roll.mutate({ campaignId, tableId: table.id, hidden: false })}
          >
            {t('roll')}
          </Button>
          <Button
            variant="ghost"
            busy={roll.isPending}
            disabled={dirty}
            onClick={() => roll.mutate({ campaignId, tableId: table.id, hidden: true })}
          >
            {t('rollHidden')}
          </Button>
          {roll.data ? (
            <span role="status" className="text-sm">
              <strong>{roll.data.roll}</strong>: {roll.data.entry}
              {roll.data.log.hidden ? (
                <span className="text-xs text-ink-muted"> {t('hiddenMark')}</span>
              ) : null}
            </span>
          ) : null}
          <Button
            variant="danger"
            className="ml-auto"
            busy={del.isPending}
            onClick={() =>
              confirm(t('deleteTableConfirm', { name: table.name })) &&
              del.mutate({ campaignId, tableId: table.id })
            }
          >
            {tc('delete')}
          </Button>
        </div>
        {dirty ? <p className="text-xs text-ink-muted">{t('saveBeforeRolling')}</p> : null}
        <ErrorText>
          {save.error
            ? tableError(t, save.error)
            : roll.error
              ? tableError(t, roll.error)
              : del.error
                ? tableError(t, del.error)
                : null}
        </ErrorText>
      </article>
    </Card>
  );
}

/** Compact card for the GM table screen: one-click rolls on every table. */
export function TablesQuickCard({ campaignId }: { campaignId: string }) {
  const tables = useQuery(orpc.tables.list.queryOptions({ input: { campaignId } }));
  const roll = useMutation(orpc.tables.roll.mutationOptions());
  const t = useT(tools);
  const last =
    roll.data && roll.variables
      ? { ...roll.data, name: tables.data?.find((table) => table.id === roll.variables!.tableId)?.name }
      : null;
  return (
    <Card>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-heading text-xl">{t('yourTables')}</h2>
        <Link href={`/c/${campaignId}/tables`} className="text-xs text-accent underline">
          {t('manageTables')}
        </Link>
      </div>
      {tables.data?.length ? (
        <ul className="divide-y divide-rule text-sm">
          {tables.data.map((table) => (
            <li key={table.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span>
                {table.name} <span className="text-xs text-ink-muted">({table.die})</span>
              </span>
              <span className="flex gap-1">
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  aria-label={t('rollTable', { name: table.name })}
                  disabled={roll.isPending}
                  onClick={() => roll.mutate({ campaignId, tableId: table.id, hidden: false })}
                >
                  {t('roll')}
                </Button>
                <Button
                  variant="ghost"
                  className="px-2 py-1 text-xs"
                  aria-label={t('rollTableHidden', { name: table.name })}
                  disabled={roll.isPending}
                  onClick={() => roll.mutate({ campaignId, tableId: table.id, hidden: true })}
                >
                  {t('hidden')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">
          {t('noTablesShort')}{' '}
          <Link href={`/c/${campaignId}/tables`} className="text-accent underline">
            {t('makeTable')}
          </Link>
          .
        </p>
      )}
      {last ? (
        <p role="status" className="mt-2 text-sm">
          {last.name}: <strong>{last.roll}</strong> — {last.entry}
          {last.log.hidden ? <span className="text-xs text-ink-muted"> {t('hiddenMark')}</span> : null}
        </p>
      ) : null}
    </Card>
  );
}
