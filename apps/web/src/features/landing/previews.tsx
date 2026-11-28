import Image from 'next/image';
import type { Translator } from '@/i18n/core';
import type { shell } from '@/i18n/messages/shell';
import type { game } from '@/i18n/messages/game';

type T = Translator<typeof shell>;
type G = Translator<typeof game>;

/** Static, decorative previews for the landing page (no data): drawn with the same tokens as the real screens. */

function Dots({ used, of }: { used: number; of: number }) {
  return (
    <span className="flex gap-0.5" aria-hidden>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={`h-2 w-2 rounded-full border border-ink ${i < used ? 'bg-ink' : ''}`} />
      ))}
    </span>
  );
}

function Slot({ label, item, dots }: { label: string; item?: string; dots?: [number, number] }) {
  return (
    <div className="flex min-h-16 flex-col justify-between border border-rule-strong/80 bg-paper-raised p-1.5">
      <span className="text-[10px] uppercase tracking-wide text-ink-muted">{label}</span>
      {item ? (
        <span className="flex items-end justify-between gap-1 text-sm leading-tight">
          <span>{item}</span>
          {dots ? <Dots used={dots[0]} of={dots[1]} /> : null}
        </span>
      ) : null}
    </div>
  );
}

export function SheetPreview({ t, tg }: { t: T; tg: G }) {
  return (
    <div aria-hidden className="space-y-3 border border-rule-strong bg-paper p-4">
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          [tg('str'), '9/11'],
          [tg('dex'), '12'],
          [tg('wil'), '8'],
          [tg('hp'), '4/5'],
        ].map(([k, v]) => (
          <div key={k} className="border border-rule-strong/80 py-1">
            <div className="font-heading text-xs tracking-wide text-ink-muted">{k}</div>
            <div className="text-lg font-medium">{v}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        <Slot label={tg('slot.mainPaw')} item={t('previewNeedle')} dots={[1, 3]} />
        <Slot label={tg('slot.offPaw')} item={t('previewTorches')} dots={[2, 3]} />
        <Slot label={tg('body')} item={t('previewCloak')} dots={[0, 3]} />
        <Slot label={tg('body')} />
        <Slot label={tg('pack')} item={t('previewRations')} dots={[1, 3]} />
        <Slot label={tg('pack')} />
        <div className="col-span-2 flex items-center justify-center border border-danger/70 bg-paper-raised p-1.5 text-sm text-danger">
          {tg('condition.exhausted')}
        </div>
      </div>
    </div>
  );
}

const TILES = [
  ['hex-forest', 0, 0],
  ['hex-vilage', 1, 0],
  ['hex-river', 2, 0],
  ['hex-forest', 0.5, 0.75],
  ['hex-city', 1.5, 0.75],
  ['hex-vilage', 2.5, 0.75],
] as const;

export function MapPreview({ t }: { t: T }) {
  return (
    <div aria-hidden className="relative mx-auto aspect-[4/2.4] w-full max-w-sm">
      {TILES.map(([tile, x, y], i) => (
        <Image
          key={i}
          src={`/images/hexes/${tile}.webp`}
          alt=""
          width={160}
          height={160}
          className="absolute w-[28.6%]"
          style={{ left: `${x * 28.6}%`, top: `${y * 44}%` }}
        />
      ))}
      <span className="ribbon absolute left-[43%] top-[48%] -translate-x-1/2 text-sm">
        {t('previewPlace')}
      </span>
    </div>
  );
}

export function TablePreview({ t }: { t: T }) {
  return (
    <ul aria-hidden className="divide-y divide-rule border border-rule-strong bg-paper text-sm">
      {[t('previewLog3'), t('previewLog1'), t('previewLog2')].map((line) => (
        <li key={line} className="px-3 py-2">
          {line}
        </li>
      ))}
    </ul>
  );
}
