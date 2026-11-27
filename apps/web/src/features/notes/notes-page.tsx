'use client';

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

type Link = { type: 'hex'; q: number; r: number } | { type: 'settlement'; settlementId: string } | null;
type Draft = { title: string; body: string; visibility: NoteVisibility; memberIds: string[]; link: Link };

const VISIBILITY: Record<NoteVisibility, { label: string; help: string }> = {
  party: { label: 'Party', help: 'Everyone at the table' },
  members: { label: 'Chosen members', help: 'You, the members you pick, and the GMs' },
  gm: { label: 'GM only', help: 'You and the GMs' },
  private: { label: 'Private', help: 'Only you (not even the GM)' },
};

function noteMessage(error: unknown): string {
  if (error instanceof ORPCError && error.code === 'NOTE_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'MEMBERS_REQUIRED') return 'Pick at least one member to share it with.';
    if (rule === 'NOT_A_MEMBER') return 'Someone you picked is no longer in the campaign.';
    if (rule === 'LINK_NOT_FOUND') return 'That place is not on the map (or not revealed to you).';
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT')
    return 'Someone else changed this note first. Their version is loaded; make your change again.';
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
  const params = useSearchParams();
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const notes = useQuery(orpc.notes.list.queryOptions({ input: { campaignId } }));
  const { live } = useCampaignEvents(campaignId);
  const [filter, setFilter] = useState<'all' | 'mine' | 'others'>('all');
  const initialHex = params.get('hex');
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [editing, setEditing] = useState<string | null>(null);

  if (campaign.isPending || notes.isPending) return <p className="text-ink-muted">Loading notes…</p>;
  if (campaign.isError || notes.isError) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Could not load the notes</p>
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
      <PageTitle
        aside={
          <span className="flex items-center gap-2 text-xs text-ink-muted">
            <span className={`h-2 w-2 rounded-full ${live ? 'bg-moss' : 'bg-warn'}`} aria-hidden />
            {live ? 'Live' : 'Reconnecting…'}
          </span>
        }
      >
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · Notes
      </PageTitle>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label="Show"
          className="flex rounded-[var(--radius-card)] border border-rule"
        >
          {(
            [
              ['all', 'All'],
              ['mine', 'Mine'],
              ['others', 'From others'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={filter === key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-sm ${filter === key ? 'bg-paper-sunken font-semibold text-ink' : 'text-ink-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {!creating ? (
          <Button className="ml-auto" onClick={() => setCreating(true)}>
            New note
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
            {notes.data.length === 0
              ? isGm
                ? 'No notes yet. Write handouts here as GM-only drafts, then share them when the mice find them.'
                : 'No notes yet. Keep track of rumours, debts and plans here; share them with the party or keep them private.'
              : 'Nothing matches this filter.'}
          </p>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Notes">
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
                <NoteCard campaignId={campaignId} note={n} onEdit={() => setEditing(n.id)} />
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}

function visibilityBadge(n: NoteDto) {
  if (n.visibility === 'members') return `Shared with ${n.members.map((m) => m.displayName).join(', ')}`;
  return VISIBILITY[n.visibility].label;
}

function NoteCard({ campaignId, note, onEdit }: { campaignId: string; note: NoteDto; onEdit: () => void }) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.notes.list.key() });
  const del = useMutation(orpc.notes.delete.mutationOptions({ onSuccess: refresh }));
  const share = useMutation(orpc.notes.update.mutationOptions({ onSuccess: refresh, onError: refresh }));
  return (
    <Card>
      <article aria-label={note.title}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl leading-tight">{note.title}</h2>
            <p className="text-xs text-ink-muted">
              {note.isYours ? 'You' : (note.author.displayName ?? 'A former member')} ·{' '}
              {new Date(note.updatedAt).toLocaleString(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={note.visibility === 'party' ? 'ok' : note.visibility === 'gm' ? 'gm' : 'neutral'}>
              {visibilityBadge(note)}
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
        {note.canEdit || note.canDelete ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {note.canEdit ? (
              <Button variant="secondary" className="px-3 py-1 text-xs" onClick={onEdit}>
                Edit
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
                Share with the party
              </Button>
            ) : null}
            {note.canDelete ? (
              <Button
                variant="danger"
                className="px-3 py-1 text-xs"
                busy={del.isPending}
                onClick={() =>
                  confirm(`Delete “${note.title}”?`) && del.mutate({ campaignId, noteId: note.id })
                }
              >
                Delete
              </Button>
            ) : null}
          </div>
        ) : null}
        <ErrorText>
          {del.error ? noteMessage(del.error) : share.error ? noteMessage(share.error) : null}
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
        label: `Hex ${h.q},${h.r}${h.name ? ` · ${h.name}` : s ? ` · ${s.name}` : ''}`,
      };
    }),
    ...(map.data?.settlements ?? []).map((s) => ({
      key: `settlement:${s.id}`,
      label: `Settlement · ${s.name}`,
    })),
  ];

  return (
    <Card>
      <form
        className="space-y-3"
        aria-label={note ? `Edit ${note.title}` : 'New note'}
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
        <Field label="Title" htmlFor="note-title">
          <Input
            id="note-title"
            value={draft.title}
            maxLength={120}
            required
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </Field>
        <Field label="Text" htmlFor="note-body">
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
            Who can read it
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
                {VISIBILITY[v].label} <span className="text-xs text-ink-muted">— {VISIBILITY[v].help}</span>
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
                  {m.role === 'gm' ? <span className="text-xs text-ink-muted">(GM)</span> : null}
                </label>
              ))}
            </div>
          ) : null}
          {isGm && draft.visibility === 'gm' ? (
            <p className="text-xs text-ink-muted">
              Tip: write handouts as GM-only drafts and share them when the mice find them.
            </p>
          ) : null}
        </fieldset>
        {places.length ? (
          <label className="block text-xs text-ink-muted">
            Linked place
            <select
              value={linkKey(draft.link)}
              onChange={(e) => setDraft({ ...draft, link: parseLink(e.target.value) })}
              className="mt-1 block w-full max-w-sm rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
            >
              <option value="">None</option>
              {places.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <ErrorText>{error ? noteMessage(error) : null}</ErrorText>
        <div className="flex gap-2">
          <Button type="submit" busy={create.isPending || update.isPending} disabled={!draft.title.trim()}>
            {note ? 'Save note' : 'Add note'}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
