'use client';

import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { srd } from '@mausritter/rules';
import type { CardSourceInput } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, Field, Input, Textarea } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { cards } from '@/i18n/messages/cards';
import { CardView } from './card-view';
import { useHideCard, useShowCard, useShownCard } from './use-cards';

const KINDS = ['custom', 'creature', 'bestiary', 'note', 'room'] as const;
type Kind = (typeof KINDS)[number];

const selectClass =
  'w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none';

/**
 * The table's encounter card. Everyone sees what is shown; the GM also gets the controls to show a card
 * (from a sheet, the bestiary, a note, a site room, or their own words) and to take it away.
 */
export function CardPanel({ campaignId, isGm }: { campaignId: string; isGm: boolean }) {
  const t = useT(cards);
  const shown = useShownCard(campaignId);
  const hide = useHideCard(campaignId);
  if (!isGm && !shown.data) return null;
  return (
    <Card>
      <h2 className="font-heading text-xl">{t('onTheTable')}</h2>
      {shown.data ? (
        <div className="mt-3 border border-rule-strong/70 bg-paper p-4">
          <CardView card={shown.data} />
        </div>
      ) : (
        <p className="mt-1 text-sm text-ink-muted">{t('nothingShown')}</p>
      )}
      {isGm && shown.data ? (
        <Button variant="secondary" className="mt-3" busy={hide.isPending} onClick={() => hide.mutate()}>
          {t('hide')}
        </Button>
      ) : null}
      {isGm ? <ShowForm campaignId={campaignId} /> : null}
    </Card>
  );
}

function ShowForm({ campaignId }: { campaignId: string }) {
  const t = useT(cards);
  const id = useId();
  const show = useShowCard(campaignId);
  const [kind, setKind] = useState<Kind>('custom');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [caption, setCaption] = useState('');
  const [pick, setPick] = useState('');
  const [room, setRoom] = useState(0);
  const ref = { input: { campaignId } };
  const characters = useQuery({ ...orpc.character.list.queryOptions(ref), enabled: kind === 'creature' });
  const notes = useQuery({ ...orpc.notes.list.queryOptions(ref), enabled: kind === 'note' });
  const sites = useQuery({ ...orpc.sites.list.queryOptions(ref), enabled: kind === 'room' });
  const site = sites.data?.find((s) => s.id === pick);

  const source = ((): CardSourceInput | null => {
    switch (kind) {
      case 'custom':
        return title.trim() ? { kind, title, text } : null;
      case 'creature':
        return pick ? { kind, characterId: pick } : null;
      case 'bestiary':
        return pick ? { kind, key: pick } : null;
      case 'note':
        return pick ? { kind, noteId: pick } : null;
      case 'room':
        return site ? { kind, siteId: site.id, room } : null;
    }
  })();

  const options = (() => {
    switch (kind) {
      case 'creature':
        return (characters.data ?? []).map((c) => ({ value: c.id, label: c.name }));
      case 'bestiary':
        return srd.CREATURES.map((c) => ({ value: c.key, label: c.name }));
      case 'note':
        return (notes.data ?? []).map((n) => ({ value: n.id, label: n.title }));
      case 'room':
        return (sites.data ?? []).map((s) => ({ value: s.id, label: s.name }));
      default:
        return [];
    }
  })();
  const pickLabel = { creature: t('character'), bestiary: t('creature'), note: t('note'), room: t('site') };

  return (
    <form
      className="mt-5 space-y-3 border-t border-rule pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!source) return;
        show.mutate(
          { source, caption: caption.trim() || undefined },
          {
            onSuccess: () => {
              setTitle('');
              setText('');
              setCaption('');
            },
          },
        );
      }}
    >
      <h3 className="font-heading text-lg">{t('showTitle')}</h3>
      <Field label={t('kind')} htmlFor={`${id}-kind`}>
        <select
          id={`${id}-kind`}
          className={selectClass}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as Kind);
            setPick('');
            setRoom(0);
          }}
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`kind.${k}`)}
            </option>
          ))}
        </select>
      </Field>
      {kind === 'custom' ? (
        <>
          <Field label={t('title')} htmlFor={`${id}-title`}>
            <Input
              id={`${id}-title`}
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field label={t('text')} htmlFor={`${id}-text`}>
            <Textarea
              id={`${id}-text`}
              rows={3}
              value={text}
              maxLength={1000}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
        </>
      ) : (
        <Field label={pickLabel[kind]} htmlFor={`${id}-pick`}>
          <select
            id={`${id}-pick`}
            className={selectClass}
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">{options.length ? t('pick') : t('none')}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      {kind === 'room' && site ? (
        <Field label={t('room')} htmlFor={`${id}-room`}>
          <select
            id={`${id}-room`}
            className={selectClass}
            value={room}
            onChange={(e) => setRoom(Number(e.target.value))}
          >
            {Array.from({ length: site.roomCount }, (_, i) => (
              <option key={i} value={i}>
                {t('roomN', { n: i + 1 })}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label={t('caption')} htmlFor={`${id}-caption`} hint={t('captionHint')}>
        <Input
          id={`${id}-caption`}
          value={caption}
          maxLength={200}
          onChange={(e) => setCaption(e.target.value)}
        />
      </Field>
      <p className="text-xs text-ink-muted">{t('snapshotHint')}</p>
      <ErrorText>{show.error ? errorMessage(show.error) : null}</ErrorText>
      <Button type="submit" disabled={!source} busy={show.isPending}>
        {t('show')}
      </Button>
    </form>
  );
}
