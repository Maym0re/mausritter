'use client';

import { useDraft } from '@/shared/use-draft';
import { LocationCard } from './location-card';
import { ShowCardButton } from '@/features/cards/show-card-button';
import type { CardSourceInput } from '@mausritter/contracts';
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
import { useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { common } from '@/i18n/messages/common';
import { sites as sitesMessages } from '@/i18n/messages/sites';

const THEME: ThemePart[] = ['construction', 'ruination', 'inhabitants', 'goal', 'secret'];
const QUESTIONS = ['settlement', 'magical', 'defended', 'adversity'] as const;
const ENCOUNTER_HINT = ['common', 'common', 'common', 'uncommon', 'uncommon', 'strange'] as const;

function siteError(t: Translator<typeof sitesMessages>, error: unknown) {
  if (error instanceof ORPCError && error.code === 'SITE_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'TOO_MANY_ROOMS') return t('error.tooManyRooms');
    if (rule === 'LAST_ROOM') return t('error.lastRoom');
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT') return t('error.versionConflict');
  return errorMessage(error);
}

export function SitePage({ campaignId, siteId }: { campaignId: string; siteId: string }) {
  const t = useT(sitesMessages);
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

  if (site.isPending) return <p className="text-ink-muted">{t('loadingSite')}</p>;
  if (site.isError) {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('couldNotOpen')}</p>
        <p className="mt-1 text-sm text-ink-muted">{errorMessage(site.error)}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}/sites`}>
          {t('allSites')}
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
          {t('backToSites')}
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
                t('notOnMap')
              )}{' '}
              {t('seed', { seed: s.seed })}
            </span>
          }
        >
          {s.name}
        </PageTitle>
      </div>
      <ErrorText>{error ? siteError(t, error) : null}</ErrorText>
      <LocationCard campaignId={campaignId} siteId={siteId} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="font-heading text-xl">{t('theme')}</h2>
          <dl className="mt-2 divide-y divide-rule">
            {THEME.map((part) => (
              <div key={part} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {t(`theme.${part}`)}
                  </dt>
                  <dd>{doc.theme[part]}</dd>
                </div>
                <Button
                  variant="ghost"
                  className="px-2 py-1 text-xs"
                  aria-label={t(`rerollTheme.${part}`)}
                  disabled={reroll.isPending}
                  onClick={() => reroll.mutate({ ...ref, target: { kind: 'theme', part } })}
                >
                  {t('reroll')}
                </Button>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-ink-muted">{t('factionsHint')}</p>
        </Card>
        <EncounterTable
          campaignId={campaignId}
          site={s}
          onSave={(encounters) => update.mutate({ ...ref, expectedVersion: s.version, encounters })}
          busy={update.isPending}
        />
      </div>

      <section aria-label={t('rooms')} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-2xl">{t('rooms')}</h2>
          <Button variant="secondary" busy={addRoom.isPending} onClick={() => addRoom.mutate(ref)}>
            {t('addRoom')}
          </Button>
        </div>
        {doc.rooms.map((room, index) => (
          <RoomCard
            key={index}
            index={index}
            room={room}
            showSource={{ kind: 'room', siteId, room: index }}
            campaignId={campaignId}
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
          onClick={() => confirm(t('deleteConfirm', { name: s.name })) && del.mutate(ref)}
        >
          {t('deleteSite')}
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
  const t = useT(sitesMessages);
  // A draft that keeps unsaved rows when the site changes underneath (PT-001).
  const encounters = site.document.encounters;
  const { draft, set, dirty } = useDraft(Object.fromEntries(encounters.map((e, i) => [String(i), e])));
  const rows = encounters.map((_, i) => draft[String(i)] as string);
  const setRows = (next: string[]) => set(Object.fromEntries(next.map((e, i) => [String(i), e])));
  const roll = useMutation(orpc.sites.rollEncounter.mutationOptions());
  return (
    <Card>
      <h2 className="font-heading text-xl">{t('encounters')}</h2>
      <form
        className="mt-2 space-y-1.5"
        aria-label={t('encounterTable')}
        onSubmit={(e) => {
          e.preventDefault();
          onSave(rows);
        }}
      >
        {rows.map((row, i) => (
          <label key={i} className="flex items-center gap-2 text-sm">
            <span className="w-5 text-right font-semibold tabular-nums">{i + 1}</span>
            <Input
              aria-label={t('encounter', { n: i + 1 })}
              value={row}
              maxLength={200}
              placeholder={t('encounterPlaceholder', { hint: t(`rarity.${ENCOUNTER_HINT[i]!}`) })}
              onChange={(e) => setRows(rows.map((r, j) => (j === i ? e.target.value : r)))}
            />
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="submit" variant="secondary" busy={busy} disabled={!dirty}>
            {t('saveTable')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            busy={roll.isPending}
            onClick={() => roll.mutate({ campaignId, siteId: site.id })}
          >
            {t('rollHidden')}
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
  const t = useT(sitesMessages);
  return (
    <li>
      <span className="font-medium">{item.text}</span>
      {item.sword ? (
        <span className="block text-xs text-ink-muted">
          {item.sword.power}
          {item.sword.curse
            ? t('curse', {
                curse: item.sword.curse.curse,
                liftedBy: item.sword.curse.liftedBy.toLowerCase(),
              })
            : ''}
        </span>
      ) : null}
    </li>
  );
}

function RoomCard({
  index,
  room,
  campaignId,
  showSource,
  busy,
  onReroll,
  onHoard,
  onSave,
  onRemove,
}: {
  index: number;
  room: SiteRoom;
  campaignId: string;
  showSource: CardSourceInput;
  busy: boolean;
  onReroll: () => void;
  onHoard: (bonuses: number) => void;
  onSave: (patch: Partial<Pick<SiteRoom, 'type' | 'creature' | 'treasure' | 'notes'>>) => void;
  onRemove: () => void;
}) {
  const t = useT(sitesMessages);
  const tc = useT(common);
  // Keeps unsaved notes when another room (or anyone) saves the site (PT-001).
  const { draft, set } = useDraft({ notes: room.notes });
  const notes = draft.notes;
  const setNotes = (value: string) => set({ notes: value });
  const [questions, setQuestions] = useState<boolean[]>([false, false, false, false]);
  return (
    <Card>
      <article aria-label={t('room', { n: index + 1 })} className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-heading text-xl">{t('room', { n: index + 1 })}</h3>
          <select
            aria-label={t('roomType', { n: index + 1 })}
            value={room.type}
            onChange={(e) => onSave({ type: e.target.value as SiteRoom['type'] })}
            className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1 text-sm"
          >
            {ROOM_TYPES_LIST.map((type) => (
              <option key={type} value={type}>
                {t(`room.${type}`)}
              </option>
            ))}
          </select>
          {room.creature ? <Badge tone="warn">{t('creatureBadge')}</Badge> : null}
          {room.treasure ? <Badge tone="ok">{t('treasureBadge')}</Badge> : null}
          <span className="ml-auto flex flex-wrap items-center gap-1">
            <ShowCardButton campaignId={campaignId} source={showSource} />
            <Button variant="ghost" className="px-2 py-1 text-xs" disabled={busy} onClick={onReroll}>
              {t('rerollRoom')}
            </Button>
            <Button
              variant="ghost"
              className="px-2 py-1 text-xs"
              disabled={busy}
              onClick={() => confirm(t('removeRoomConfirm', { n: index + 1 })) && onRemove()}
            >
              {tc('remove')}
            </Button>
          </span>
        </div>
        <p className="text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {t(`room.${room.type}`)}:{' '}
          </span>
          {room.detail}
        </p>
        {room.creature ? (
          <p className="text-xs text-ink-muted">
            {room.type === 'lair' ? t('creatureHereLair') : t('creatureHere')}
          </p>
        ) : null}
        {room.hoard.length ? (
          <div className="text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('treasure')}</p>
            <ul className="list-inside list-disc">
              {room.hoard.map((item, i) => (
                <Treasure key={i} item={item} />
              ))}
            </ul>
          </div>
        ) : null}
        <details className="text-sm">
          <summary className="cursor-pointer text-accent">
            {room.hoard.length ? t('rerollHoard') : t('placeHoard')}
          </summary>
          <fieldset className="mt-2 space-y-1">
            <legend className="text-xs text-ink-muted">{t('hoardQuestions')}</legend>
            {QUESTIONS.map((q, i) => (
              <label key={q} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={questions[i]}
                  onChange={(e) => setQuestions(questions.map((v, j) => (j === i ? e.target.checked : v)))}
                />
                {t(`question.${q}`)}
              </label>
            ))}
            <Button
              variant="secondary"
              className="mt-1 px-3 py-1 text-xs"
              disabled={busy}
              onClick={() => onHoard(questions.filter(Boolean).length)}
            >
              {t('rollHoard', { count: 2 + questions.filter(Boolean).length })}
            </Button>
          </fieldset>
        </details>
        <div className="space-y-1">
          <Textarea
            aria-label={t('roomNotes', { n: index + 1 })}
            value={notes}
            maxLength={2000}
            placeholder={t('roomNotesPlaceholder')}
            onChange={(e) => setNotes(e.target.value)}
          />
          {notes !== room.notes ? (
            <Button
              variant="secondary"
              className="px-3 py-1 text-xs"
              disabled={busy}
              onClick={() => onSave({ notes })}
            >
              {t('saveNotes')}
            </Button>
          ) : null}
        </div>
      </article>
    </Card>
  );
}
