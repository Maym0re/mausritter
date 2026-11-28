'use client';

import { ShowCardButton } from '@/features/cards/show-card-button';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { NoteDto, NoteVisibility } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Field, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { LiveStatus } from '@/features/campaigns/presence';
import { useLocale, useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { common } from '@/i18n/messages/common';
import { notes as notesMessages } from '@/i18n/messages/notes';

type Link = { type: 'hex'; q: number; r: number } | { type: 'settlement'; settlementId: string } | null;
type Draft = { title: string; body: string; visibility: NoteVisibility; memberIds: string[]; link: Link };
type T = Translator<typeof notesMessages>;

function noteMessage(t: T, error: unknown): string {
  if (error instanceof ORPCError && error.code === 'NOTE_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'MEMBERS_REQUIRED') return t('error.membersRequired');
    if (rule === 'NOT_A_MEMBER') return t('error.notAMember');
    if (rule === 'LINK_NOT_FOUND') return t('error.linkNotFound');
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT') return t('error.versionConflict');
  return errorMessage(error);
}

const linkKey = (l: Link) =>
  l === null ? '' : l.type === 'hex' ? `hex:${l.q},${l.r}` : `settlement:${l.settlementId}`;
function parseLink(key: string): Link {
  if (key.startsWith('hex:')) {
    const [q, r] = key.slice(4).split(',').map(Number);
    return { type: 'hex', q: q!, r: r! };
  }
  if (key.startsWith('settlement:')) return { type: 'settlement', settlementId: key.slice(11) };
  return null;
}

/** Notes and handouts (docs/rules/notes.md): readers by visibility, links to revealed places. */
export function NotesPage({ campaignId }: { campaignId: string }) {
  const t = useT(notesMessages);
  const params = useSearchParams();
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const notes = useQuery(orpc.notes.list.queryOptions({ input: { campaignId } }));
  const { live } = useCampaignEvents(campaignId);
  const [filter, setFilter] = useState<'all' | 'mine' | 'others'>('all');
  const initialHex = params.get('hex');
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [editing, setEditing] = useState<string | null>(null);

  if (campaign.isPending || notes.isPending) return <p className="text-ink-muted">{t('loadingNotes')}</p>;
  if (campaign.isError || notes.isError) {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('couldNotLoad')}</p>
        <p className="mt-1 text-sm text-ink-muted">{errorMessage(campaign.error ?? notes.error)}</p>
      </Card>
    );
  }
  const isGm = campaign.data.role === 'gm';
  const shown = notes.data.filter((n) =>
    filter === 'mine' ? n.isYours : filter === 'others' ? !n.isYours : true,
  );

  return (
    <div className="space-y-5">
      <PageTitle aside={<LiveStatus campaignId={campaignId} where="notes" live={live} />}>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · {t('title')}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label={t('show')}
          className="flex rounded-[var(--radius-card)] border border-rule"
        >
          {(['all', 'mine', 'others'] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={filter === key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-sm ${filter === key ? 'bg-paper-sunken font-semibold text-ink' : 'text-ink-muted'}`}
            >
              {t(`filter.${key}`)}
            </button>
          ))}
        </div>
        {!creating ? (
          <Button className="ml-auto" onClick={() => setCreating(true)}>
            {t('newNote')}
          </Button>
        ) : null}
      </div>

      {creating ? (
        <NoteEditor
          campaignId={campaignId}
          isGm={isGm}
          initial={{
            title: '',
            body: '',
            visibility: isGm ? 'gm' : 'party',
            memberIds: [],
            link: initialHex ? parseLink(`hex:${initialHex}`) : null,
          }}
          onDone={() => setCreating(false)}
        />
      ) : null}

      {shown.length === 0 ? (
        <Card>
          <p className="text-sm text-ink-muted">
            {notes.data.length === 0 ? (isGm ? t('emptyGm') : t('emptyPlayer')) : t('noMatch')}
          </p>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label={t('title')}>
          {shown.map((n) =>
            editing === n.id ? (
              <li key={n.id}>
                <NoteEditor
                  campaignId={campaignId}
                  isGm={isGm}
                  note={n}
                  initial={{
                    title: n.title,
                    body: n.body,
                    visibility: n.visibility,
                    memberIds: n.members.map((m) => m.userId),
                    link:
                      n.link === null
                        ? null
                        : n.link.type === 'hex'
                          ? { type: 'hex', q: n.link.q, r: n.link.r }
                          : { type: 'settlement', settlementId: n.link.settlementId },
                  }}
                  onDone={() => setEditing(null)}
                />
              </li>
            ) : (
              <li key={n.id}>
                <NoteCard campaignId={campaignId} note={n} isGm={isGm} onEdit={() => setEditing(n.id)} />
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}

function visibilityBadge(t: T, n: NoteDto) {
  if (n.visibility === 'members')
    return t('sharedWith', { names: n.members.map((m) => m.displayName).join(', ') });
  return t(`visibility.${n.visibility}`);
}

function NoteCard({
  campaignId,
  note,
  isGm,
  onEdit,
}: {
  campaignId: string;
  note: NoteDto;
  isGm: boolean;
  onEdit: () => void;
}) {
  const t = useT(notesMessages);
  const tc = useT(common);
  const locale = useLocale();
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.notes.list.key() });
  const del = useMutation(orpc.notes.delete.mutationOptions({ onSuccess: refresh }));
  const share = useMutation(orpc.notes.update.mutationOptions({ onSuccess: refresh, onError: refresh }));
  return (
    <Card>
      <article aria-label={note.title}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-heading text-xl leading-tight">{note.title}</h2>
            <p className="text-xs text-ink-muted">
              {note.isYours ? t('you') : (note.author.displayName ?? t('formerMember'))} ·{' '}
              {new Date(note.updatedAt).toLocaleString(locale, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={note.visibility === 'party' ? 'ok' : note.visibility === 'gm' ? 'gm' : 'neutral'}>
              {visibilityBadge(t, note)}
            </Badge>
            {note.link ? (
              <Link
                href={
                  note.link.type === 'hex'
                    ? `/c/${campaignId}/map?hex=${note.link.q},${note.link.r}`
                    : `/c/${campaignId}/map`
                }
                className="text-xs text-accent underline"
              >
                {note.link.type === 'hex' ? '⬡' : '⌂'} {note.link.label}
              </Link>
            ) : null}
          </div>
        </div>
        {note.body ? <p className="mt-2 whitespace-pre-line text-sm">{note.body}</p> : null}
        {isGm ? (
          <ShowCardButton
            className="mt-3"
            campaignId={campaignId}
            source={{ kind: 'note', noteId: note.id }}
          />
        ) : null}
        {note.canEdit || note.canDelete ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {note.canEdit ? (
              <Button variant="secondary" className="px-3 py-1 text-xs" onClick={onEdit}>
                {t('edit')}
              </Button>
            ) : null}
            {note.canEdit && note.visibility !== 'party' && note.visibility !== 'private' ? (
              <Button
                variant="secondary"
                className="px-3 py-1 text-xs"
                busy={share.isPending}
                onClick={() =>
                  share.mutate({
                    campaignId,
                    noteId: note.id,
                    expectedVersion: note.version,
                    visibility: 'party',
                  })
                }
              >
                {t('shareWithParty')}
              </Button>
            ) : null}
            {note.canDelete ? (
              <Button
                variant="danger"
                className="px-3 py-1 text-xs"
                busy={del.isPending}
                onClick={() =>
                  confirm(t('deleteConfirm', { title: note.title })) &&
                  del.mutate({ campaignId, noteId: note.id })
                }
              >
                {tc('delete')}
              </Button>
            ) : null}
          </div>
        ) : null}
        <ErrorText>
          {del.error ? noteMessage(t, del.error) : share.error ? noteMessage(t, share.error) : null}
        </ErrorText>
      </article>
    </Card>
  );
}

function NoteEditor({
  campaignId,
  isGm,
  note,
  initial,
  onDone,
}: {
  campaignId: string;
  isGm: boolean;
  note?: NoteDto;
  initial: Draft;
  onDone: () => void;
}) {
  const t = useT(notesMessages);
  const tc = useT(common);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(initial);
  const members = useQuery(orpc.campaign.members.queryOptions({ input: { campaignId } }));
  const map = useQuery(orpc.map.get.queryOptions({ input: { campaignId } }));
  const done = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.notes.list.key() });
    onDone();
  };
  const create = useMutation(orpc.notes.create.mutationOptions({ onSuccess: done }));
  const update = useMutation(
    orpc.notes.update.mutationOptions({
      onSuccess: done,
      onError: () => void queryClient.invalidateQueries({ queryKey: orpc.notes.list.key() }),
    }),
  );
  const error = create.error ?? update.error;
  const others = (members.data ?? []).filter((m) => !m.isYou);
  const places = [
    ...(map.data?.hexes ?? []).map((h) => {
      const s = h.settlementId ? map.data?.settlements.find((x) => x.id === h.settlementId) : undefined;
      return {
        key: `hex:${h.q},${h.r}`,
        label: `${t('hexPlace', { q: h.q, r: h.r })}${h.name ? ` · ${h.name}` : s ? ` · ${s.name}` : ''}`,
      };
    }),
    ...(map.data?.settlements ?? []).map((s) => ({
      key: `settlement:${s.id}`,
      label: t('settlementPlace', { name: s.name }),
    })),
  ];

  return (
    <Card>
      <form
        className="space-y-3"
        aria-label={note ? t('editNote', { title: note.title }) : t('newNote')}
        onSubmit={(e) => {
          e.preventDefault();
          const memberIds = draft.visibility === 'members' ? draft.memberIds : [];
          if (note) {
            update.mutate({
              campaignId,
              noteId: note.id,
              expectedVersion: note.version,
              title: draft.title,
              body: draft.body,
              visibility: draft.visibility,
              memberIds,
              link: draft.link,
            });
          } else {
            create.mutate({ campaignId, ...draft, memberIds });
          }
        }}
      >
        <Field label={t('noteTitle')} htmlFor="note-title">
          <Input
            id="note-title"
            value={draft.title}
            maxLength={120}
            required
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </Field>
        <Field label={t('noteText')} htmlFor="note-body">
          <Textarea
            id="note-body"
            className="min-h-32"
            value={draft.body}
            maxLength={20000}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          />
        </Field>
        <fieldset className="space-y-1 text-sm">
          <legend className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {t('whoCanRead')}
          </legend>
          {(['party', 'members', 'gm', 'private'] as const).map((v) => (
            <label key={v} className="flex items-baseline gap-2">
              <input
                type="radio"
                name="visibility"
                checked={draft.visibility === v}
                onChange={() => setDraft({ ...draft, visibility: v })}
              />
              <span>
                {t(`visibility.${v}`)}{' '}
                <span className="text-xs text-ink-muted">— {t(`visibilityHelp.${v}`)}</span>
              </span>
            </label>
          ))}
          {draft.visibility === 'members' ? (
            <div className="ml-6 flex flex-wrap gap-3 pt-1">
              {others.map((m) => (
                <label key={m.userId} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.memberIds.includes(m.userId)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        memberIds: e.target.checked
                          ? [...draft.memberIds, m.userId]
                          : draft.memberIds.filter((id) => id !== m.userId),
                      })
                    }
                  />
                  {m.displayName}
                  {m.role === 'gm' ? <span className="text-xs text-ink-muted">({tc('gm')})</span> : null}
                </label>
              ))}
            </div>
          ) : null}
          {isGm && draft.visibility === 'gm' ? <p className="text-xs text-ink-muted">{t('tip')}</p> : null}
        </fieldset>
        {places.length ? (
          <label className="block text-xs text-ink-muted">
            {t('linkedPlace')}
            <select
              value={linkKey(draft.link)}
              onChange={(e) => setDraft({ ...draft, link: parseLink(e.target.value) })}
              className="mt-1 block w-full max-w-sm rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
            >
              <option value="">{t('none')}</option>
              {places.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <ErrorText>{error ? noteMessage(t, error) : null}</ErrorText>
        <div className="flex gap-2">
          <Button type="submit" busy={create.isPending || update.isPending} disabled={!draft.title.trim()}>
            {note ? t('saveNote') : t('addNote')}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            {tc('cancel')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
