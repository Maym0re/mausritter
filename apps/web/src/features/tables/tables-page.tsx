'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { CustomTableDto } from '@mausritter/contracts';
import {
  CUSTOM_TABLE_DICE,
  CUSTOM_TABLE_KINDS,
  placeholderFor,
  resizeEntries,
  type CustomTableDie,
  type CustomTableKind,
} from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, Field, Input, PageTitle } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';

export const KIND_LABEL: Record<CustomTableKind, string> = {
  encounter: 'Encounters',
  rumour: 'Rumours',
  other: 'Other',
};

function tableError(error: unknown) {
  if (error instanceof ORPCError && error.code === 'TABLE_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'TOO_MANY_TABLES') return 'A campaign can have up to 50 tables.';
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT')
    return 'Changed elsewhere first. The latest version is loaded; try again.';
  return errorMessage(error);
}

/** Custom roll tables (docs/rules/tables.md): the GM's own d4–d20 tables, rolled into the log. */
export function TablesPage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const isGm = campaign.data?.role === 'gm';
  const tables = useQuery({ ...orpc.tables.list.queryOptions({ input: { campaignId } }), enabled: isGm });
  useCampaignEvents(campaignId);

  if (campaign.isPending) return <p className="text-ink-muted">Loading…</p>;
  if (!isGm) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Roll tables are the GM’s</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          Back to the campaign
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
        · Roll tables
      </PageTitle>
      <NewTable campaignId={campaignId} />
      {tables.data?.length ? (
        <ul className="space-y-3" aria-label="Tables">
          {tables.data.map((t) => (
            <li key={`${t.id}:${t.version}`}>
              <TableEditor campaignId={campaignId} table={t} />
            </li>
          ))}
        </ul>
      ) : tables.isSuccess ? (
        <p className="text-sm text-ink-muted">
          No tables yet. The SRD suggests a d6 encounter table for each major area of your map.
        </p>
      ) : null}
    </div>
  );
}

function NewTable({ campaignId }: { campaignId: string }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CustomTableKind>('encounter');
  const [die, setDie] = useState<CustomTableDie>('d6');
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
        aria-label="New table"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ campaignId, name: name.trim(), kind, die });
        }}
      >
        <div className="min-w-48 flex-1">
          <Field label="New table" htmlFor="table-name">
            <Input
              id="table-name"
              value={name}
              maxLength={80}
              required
              placeholder="e.g. Encounters in the Old Wood"
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
        <label className="text-xs text-ink-muted">
          Kind
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as CustomTableKind)}
            className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-2 text-sm text-ink"
          >
            {CUSTOM_TABLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-muted">
          Die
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
          Create table
        </Button>
      </form>
      <ErrorText>{create.error ? tableError(create.error) : null}</ErrorText>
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
            <Field label={KIND_LABEL[table.kind]} htmlFor={`name-${table.id}`}>
              <Input
                id={`name-${table.id}`}
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
          <label className="text-xs text-ink-muted">
            Die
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
                aria-label={`${table.name} entry ${i + 1}`}
                value={entry}
                maxLength={200}
                placeholder={placeholderFor(table.kind, die, i + 1)}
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
            Save
          </Button>
          <Button
            variant="secondary"
            busy={roll.isPending}
            disabled={dirty}
            onClick={() => roll.mutate({ campaignId, tableId: table.id, hidden: false })}
          >
            Roll
          </Button>
          <Button
            variant="ghost"
            busy={roll.isPending}
            disabled={dirty}
            onClick={() => roll.mutate({ campaignId, tableId: table.id, hidden: true })}
          >
            Roll hidden
          </Button>
          {roll.data ? (
            <span role="status" className="text-sm">
              <strong>{roll.data.roll}</strong>: {roll.data.entry}
              {roll.data.log.hidden ? <span className="text-xs text-ink-muted"> (hidden)</span> : null}
            </span>
          ) : null}
          <Button
            variant="danger"
            className="ml-auto"
            busy={del.isPending}
            onClick={() =>
              confirm(`Delete “${table.name}”?`) && del.mutate({ campaignId, tableId: table.id })
            }
          >
            Delete
          </Button>
        </div>
        {dirty ? <p className="text-xs text-ink-muted">Save your changes before rolling.</p> : null}
        <ErrorText>
          {save.error
            ? tableError(save.error)
            : roll.error
              ? tableError(roll.error)
              : del.error
                ? tableError(del.error)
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
  const last =
    roll.data && roll.variables
      ? { ...roll.data, name: tables.data?.find((t) => t.id === roll.variables!.tableId)?.name }
      : null;
  return (
    <Card>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl">Your tables</h2>
        <Link href={`/c/${campaignId}/tables`} className="text-xs text-accent underline">
          Manage tables
        </Link>
      </div>
      {tables.data?.length ? (
        <ul className="divide-y divide-rule text-sm">
          {tables.data.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span>
                {t.name} <span className="text-xs text-ink-muted">({t.die})</span>
              </span>
              <span className="flex gap-1">
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  aria-label={`Roll ${t.name}`}
                  disabled={roll.isPending}
                  onClick={() => roll.mutate({ campaignId, tableId: t.id, hidden: false })}
                >
                  Roll
                </Button>
                <Button
                  variant="ghost"
                  className="px-2 py-1 text-xs"
                  aria-label={`Roll ${t.name} hidden`}
                  disabled={roll.isPending}
                  onClick={() => roll.mutate({ campaignId, tableId: t.id, hidden: true })}
                >
                  Hidden
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">
          No tables yet.{' '}
          <Link href={`/c/${campaignId}/tables`} className="text-accent underline">
            Make an encounter or rumour table
          </Link>
          .
        </p>
      )}
      {last ? (
        <p role="status" className="mt-2 text-sm">
          {last.name}: <strong>{last.roll}</strong> — {last.entry}
          {last.log.hidden ? <span className="text-xs text-ink-muted"> (hidden)</span> : null}
        </p>
      ) : null}
    </Card>
  );
}
