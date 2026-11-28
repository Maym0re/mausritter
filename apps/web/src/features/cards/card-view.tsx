'use client';

import { srd } from '@mausritter/rules';
import type { ShownCardDto } from '@mausritter/contracts';
import { useT } from '@/i18n/client';
import { cards } from '@/i18n/messages/cards';
import { rules } from '@/i18n/messages/rules';
import { sites } from '@/i18n/messages/sites';

/**
 * One encounter card, as the table sees it. `large` is for the shared screen. Labels are translated; SRD text
 * (bestiary stats, room details) stays English like the rest of the SRD data.
 */
export function CardView({ card, large = false }: { card: ShownCardDto; large?: boolean }) {
  const t = useT(cards);
  const tr = useT(rules);
  const ts = useT(sites);
  const c = card.content;
  const heading = large ? 'font-display text-5xl leading-none' : 'font-display text-3xl leading-tight';
  const body = large ? 'text-xl' : 'text-base';

  let content: React.ReactNode;
  switch (c.kind) {
    case 'creature':
      content = (
        <div className="flex items-start gap-4">
          {c.portraitUrl ? (
            // Private, auth-checked asset route: a plain img (next/image can't optimise it).
            <img
              src={c.portraitUrl}
              alt={t('portraitOf', { name: c.name })}
              className={`${large ? 'h-60 w-48' : 'h-32 w-[6.4rem]'} shrink-0 border border-rule-strong/70 object-cover`}
            />
          ) : null}
          <h2 className={heading}>{c.name}</h2>
        </div>
      );
      break;
    case 'bestiary': {
      const creature = srd.CREATURES.find((x) => x.key === c.key);
      content = creature ? (
        <div>
          <h2 className={heading}>{creature.name}</h2>
          <p className={`mt-2 font-semibold tabular-nums ${body}`}>
            {tr('stats', { hp: creature.hp, str: creature.str, dex: creature.dex, wil: creature.wil })}
            {creature.armour ? ` · ${tr('armour', { armour: creature.armour })}` : ''}
          </p>
          {creature.attacks ? (
            <p className={body}>
              <span className="font-semibold">{tr('attacks')}</span> {creature.attacks}
            </p>
          ) : null}
          {creature.wants ? (
            <p className={`mt-1 ${body}`}>
              <span className="font-semibold">{tr('wants')}</span> {creature.wants}
            </p>
          ) : null}
        </div>
      ) : (
        <h2 className={heading}>{c.key}</h2>
      );
      break;
    }
    case 'note':
      content = (
        <div>
          <h2 className={heading}>{c.title}</h2>
          {c.body ? <p className={`mt-3 whitespace-pre-wrap ${body}`}>{c.body}</p> : null}
        </div>
      );
      break;
    case 'room':
      content = (
        <div>
          <div className="font-heading text-sm font-bold tracking-wide text-ink-muted">
            {t('roomOf', { site: c.siteName, n: c.room })}
          </div>
          <h2 className={heading}>{ts(`room.${c.type}`)}</h2>
          {c.detail ? <p className={`mt-3 ${body}`}>{c.detail}</p> : null}
        </div>
      );
      break;
    case 'custom':
      content = (
        <div>
          <h2 className={heading}>{c.title}</h2>
          {c.text ? <p className={`mt-3 whitespace-pre-wrap ${body}`}>{c.text}</p> : null}
        </div>
      );
      break;
  }

  return (
    <article aria-label={t('shownToTable')} className="space-y-3">
      {content}
      {card.caption ? (
        <p className={`border-t border-rule pt-3 italic ${large ? 'text-2xl' : 'text-lg'}`}>{card.caption}</p>
      ) : null}
    </article>
  );
}
