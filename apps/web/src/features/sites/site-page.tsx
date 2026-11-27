'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import { ROOM_TYPES_LIST, type SiteDto } from '@mausritter/contracts';
import type { SiteRoom, ThemePart, TreasureFind } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';

const THEME: Array<[ThemePart, string]> = [
  ['construction', 'Construction'],
  ['ruination', 'Ruination'],
  ['inhabitants', 'Inhabitants…'],
  ['goal', '…searching for / protecting'],
  ['secret', 'Secret'],
];
const ROOM_LABEL: Record<SiteRoom['type'], string> = {
  empty: 'Empty',
  obstacle: 'Obstacle',
  trap: 'Trap',
  puzzle: 'Puzzle',
  lair: 'Lair',
};
const QUESTIONS = [
  'In a former mouse settlement, castle or dungeon',
  'In a highly magical area',
  'Defended by a great beast or devious trap',
  'The mice overcame great adversity to find it',
];
const ENCOUNTER_HINT = ['common', 'common', 'common', 'uncommon', 'uncommon', 'strange or dangerous'];

function siteError(error: unknown) {
  if (error instanceof ORPCError && error.code === 'SITE_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'TOO_MANY_ROOMS') return 'A site can have up to 30 rooms.';
    if (rule === 'LAST_ROOM') return 'A site needs at least one room.';
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT')
    return 'Changed elsewhere first. The latest version is loaded; try again.';
  return errorMessage(error);
}

export function SitePage({ campaignId, siteId }: { campaignId: string; siteId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const ref = { campaignId, siteId };
  const key = orpc.sites.get.queryKey({ input: ref });
  const site = useQuery(orpc.sites.get.queryOptions({ input: ref }));
  useCampaignEvents(campaignId);
  const onSuccess = (s: SiteDto) => queryClient.setQueryData(key, s);
  const onError = () => void queryClient.invalidateQueries({ queryKey: key });
  const reroll = useMutation(orpc.sites.reroll.mutationOptions({ onSuccess, onError }));
  const update = useMutation(orpc.sites.update.mutationOptions({ onSuccess, onError }));
  const addRoom = useMutation(orpc.sites.addRoom.mutationOptions({ onSuccess, onError }));
  const removeRoom = useMutation(orpc.sites.removeRoom.mutationOptions({ onSuccess, onError }));
  const del = useMutation(
    orpc.sites.delete.mutationOptions({ onSuccess: () => router.replace(`/c/${campaignId}/sites`) }),
  );
  const error = reroll.error ?? update.error ?? addRoom.error ?? removeRoom.error ?? del.error;

  if (site.isPending) return <p className="text-ink-muted">Loading site…</p>;
  if (site.isError) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Could not open this site</p>
        <p className="mt-1 text-sm text-ink-muted">{errorMessage(site.error)}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}/sites`}>
          All sites
        </Link>
      </Card>
    );
  }
  const s = site.data;
  const doc = s.document;

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/c/${campaignId}/sites`} className="text-sm text-ink-muted hover:text-ink">
          ← Adventure sites
        </Link>
        <PageTitle
          aside={
            <span className="text-xs text-ink-muted">
              {s.hex ? (
                <Link
                  href={`/c/${campaignId}/map?hex=${s.hex.q},${s.hex.r}`}
                  className="text-accent underline"
                >
                  ⬡ {s.hex.label}
                </Link>
              ) : (
                'Not on the map'
              )}{' '}
              · seed {s.seed}
            </span>
          }
        >
          {s.name}
        </PageTitle>
      </div>
      <ErrorText>{error ? siteError(error) : null}</ErrorText>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="font-display text-xl">Theme</h2>
          <dl className="mt-2 divide-y divide-rule">
            {THEME.map(([part, label]) => (
              <div key={part} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
                  <dd>{doc.theme[part]}</dd>
                </div>
                <Button
                  variant="ghost"
                  className="px-2 py-1 text-xs"
                  aria-label={`Reroll ${label.replace(/…/g, '').trim().toLowerCase()}`}
                  disabled={reroll.isPending}
                  onClick={() => reroll.mutate({ ...ref, target: { kind: 'theme', part } })}
                >
                  reroll
                </Button>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-ink-muted">
            Pick at least two factions: the inhabitants, and someone protecting the site from them or
            competing for the same goal.
          </p>
        </Card>
        <EncounterTable
          key={`enc:${s.version}`}
          campaignId={campaignId}
          site={s}
          onSave={(encounters) => update.mutate({ ...ref, expectedVersion: s.version, encounters })}
          busy={update.isPending}
        />
      </div>

      <section aria-label="Rooms" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl">Rooms</h2>
          <Button variant="secondary" busy={addRoom.isPending} onClick={() => addRoom.mutate(ref)}>
            Add a room
          </Button>
        </div>
        {doc.rooms.map((room, index) => (
          <RoomCard
            key={`${index}:${s.version}`}
            index={index}
            room={room}
            busy={reroll.isPending || update.isPending || removeRoom.isPending}
            onReroll={() => reroll.mutate({ ...ref, target: { kind: 'room', index } })}
            onHoard={(bonuses) => reroll.mutate({ ...ref, target: { kind: 'hoard', index, bonuses } })}
            onSave={(patch) =>
              update.mutate({ ...ref, expectedVersion: s.version, room: { index, ...patch } })
            }
            onRemove={() => removeRoom.mutate({ ...ref, index })}
          />
        ))}
      </section>

      <div className="flex justify-end">
        <Button
          variant="danger"
          busy={del.isPending}
          onClick={() => confirm(`Delete “${s.name}”?`) && del.mutate(ref)}
        >
          Delete site
        </Button>
      </div>
    </div>
  );
}

function EncounterTable({
  campaignId,
  site,
  busy,
  onSave,
}: {
  campaignId: string;
  site: SiteDto;
  busy: boolean;
  onSave: (e: string[]) => void;
}) {
  const [rows, setRows] = useState(site.document.encounters);
  const roll = useMutation(orpc.sites.rollEncounter.mutationOptions());
  const dirty = rows.some((r, i) => r !== site.document.encounters[i]);
  return (
    <Card>
      <h2 className="font-display text-xl">Encounters (d6)</h2>
      <form
        className="mt-2 space-y-1.5"
        aria-label="Encounter table"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(rows);
        }}
      >
        {rows.map((row, i) => (
          <label key={i} className="flex items-center gap-2 text-sm">
            <span className="w-5 text-right font-semibold tabular-nums">{i + 1}</span>
            <Input
              aria-label={`Encounter ${i + 1}`}
              value={row}
              maxLength={200}
              placeholder={`${ENCOUNTER_HINT[i]} — what is it doing?`}
              onChange={(e) => setRows(rows.map((r, j) => (j === i ? e.target.value : r)))}
            />
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="submit" variant="secondary" busy={busy} disabled={!dirty}>
            Save table
          </Button>
          <Button
            type="button"
            variant="ghost"
            busy={roll.isPending}
            onClick={() => roll.mutate({ campaignId, siteId: site.id })}
          >
            Roll d6 (hidden)
          </Button>
          {roll.data ? (
            <span role="status" className="text-sm">
              <strong>{roll.data.roll}</strong>: {roll.data.entry}
            </span>
          ) : null}
        </div>
      </form>
    </Card>
  );
}

function Treasure({ item }: { item: TreasureFind }) {
  return (
    <li>
      <span className="font-medium">{item.text}</span>
      {item.sword ? (
        <span className="block text-xs text-ink-muted">
          {item.sword.power}
          {item.sword.curse
            ? ` · Curse: ${item.sword.curse.curse} (lifted by: ${item.sword.curse.liftedBy.toLowerCase()})`
            : ''}
        </span>
      ) : null}
    </li>
  );
}

function RoomCard({
  index,
  room,
  busy,
  onReroll,
  onHoard,
  onSave,
  onRemove,
}: {
  index: number;
  room: SiteRoom;
  busy: boolean;
  onReroll: () => void;
  onHoard: (bonuses: number) => void;
  onSave: (patch: Partial<Pick<SiteRoom, 'type' | 'creature' | 'treasure' | 'notes'>>) => void;
  onRemove: () => void;
}) {
  const [notes, setNotes] = useState(room.notes);
  const [questions, setQuestions] = useState<boolean[]>([false, false, false, false]);
  return (
    <Card>
      <article aria-label={`Room ${index + 1}`} className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-xl">Room {index + 1}</h3>
          <select
            aria-label={`Room ${index + 1} type`}
            value={room.type}
            onChange={(e) => onSave({ type: e.target.value as SiteRoom['type'] })}
            className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm"
          >
            {ROOM_TYPES_LIST.map((t) => (
              <option key={t} value={t}>
                {ROOM_LABEL[t]}
              </option>
            ))}
          </select>
          {room.creature ? <Badge tone="warn">creature</Badge> : null}
          {room.treasure ? <Badge tone="ok">treasure</Badge> : null}
          <span className="ml-auto flex gap-1">
            <Button variant="ghost" className="px-2 py-1 text-xs" disabled={busy} onClick={onReroll}>
              Reroll room
            </Button>
            <Button
              variant="ghost"
              className="px-2 py-1 text-xs"
              disabled={busy}
              onClick={() => confirm(`Remove room ${index + 1}?`) && onRemove()}
            >
              Remove
            </Button>
          </span>
        </div>
        <p className="text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {room.type === 'lair' ? 'Lair' : ROOM_LABEL[room.type]}:{' '}
          </span>
          {room.detail}
        </p>
        {room.creature ? (
          <p className="text-xs text-ink-muted">
            A creature is here: pick one from the site’s factions
            {room.type === 'lair' ? '' : ', with a reason for being in this room'}.
          </p>
        ) : null}
        {room.hoard.length ? (
          <div className="text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Treasure</p>
            <ul className="list-inside list-disc">
              {room.hoard.map((item, i) => (
                <Treasure key={i} item={item} />
              ))}
            </ul>
          </div>
        ) : null}
        <details className="text-sm">
          <summary className="cursor-pointer text-accent">
            {room.hoard.length ? 'Reroll the hoard' : 'Place a treasure hoard'}
          </summary>
          <fieldset className="mt-2 space-y-1">
            <legend className="text-xs text-ink-muted">One extra d20 for each that is true:</legend>
            {QUESTIONS.map((q, i) => (
              <label key={q} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={questions[i]}
                  onChange={(e) => setQuestions(questions.map((v, j) => (j === i ? e.target.checked : v)))}
                />
                {q}
              </label>
            ))}
            <Button
              variant="secondary"
              className="mt-1 px-3 py-1 text-xs"
              disabled={busy}
              onClick={() => onHoard(questions.filter(Boolean).length)}
            >
              Roll hoard ({2 + questions.filter(Boolean).length} × d20)
            </Button>
          </fieldset>
        </details>
        <div className="space-y-1">
          <Textarea
            aria-label={`Room ${index + 1} notes`}
            value={notes}
            maxLength={2000}
            placeholder="Your notes for this room"
            onChange={(e) => setNotes(e.target.value)}
          />
          {notes !== room.notes ? (
            <Button
              variant="secondary"
              className="px-3 py-1 text-xs"
              disabled={busy}
              onClick={() => onSave({ notes })}
            >
              Save notes
            </Button>
          ) : null}
        </div>
      </article>
    </Card>
  );
}
