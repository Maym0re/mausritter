'use client';

import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { CharacterSheetDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { useT } from '@/i18n/client';
import { sheet as sheetMessages } from '@/i18n/messages/sheet';

/** Portraits are stored at 480 × 600 (4:5), centre-cropped, as WebP (JPEG where the browser can't encode WebP). */
const OUT_W = 480;
const OUT_H = 600;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

async function toPortrait(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.max(OUT_W / bitmap.width, OUT_H / bitmap.height);
  const w = OUT_W / scale;
  const h = OUT_H / scale;
  const canvas = document.createElement('canvas');
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('canvas unavailable');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, (bitmap.width - w) / 2, (bitmap.height - h) / 2, w, h, 0, 0, OUT_W, OUT_H);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  let blob = await encode('image/webp');
  if (!blob || blob.type !== 'image/webp') blob = await encode('image/jpeg');
  if (!blob) throw new Error('encode failed');
  return new File([blob], blob.type === 'image/webp' ? 'portrait.webp' : 'portrait.jpg', { type: blob.type });
}

/** A drawn placeholder (no third-party art): a mouse head in the ink colour. */
function Placeholder() {
  return (
    <svg viewBox="0 0 80 100" aria-hidden className="h-full w-full text-ink-muted/50">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="24" cy="34" r="12" />
        <circle cx="56" cy="34" r="12" />
        <path d="M22 50 Q40 34 58 50 Q66 64 52 76 Q40 84 28 76 Q14 64 22 50 Z" />
        <circle cx="33" cy="58" r="1.5" fill="currentColor" />
        <circle cx="47" cy="58" r="1.5" fill="currentColor" />
        <path d="M37 68 Q40 71 43 68 M30 66 L18 63 M30 69 L18 71 M50 66 L62 63 M50 69 L62 71" />
      </g>
    </svg>
  );
}

export function Portrait({
  sheet,
  onSaved,
}: {
  sheet: CharacterSheetDto;
  onSaved: (s: CharacterSheetDto) => void;
}) {
  const t = useT(sheetMessages);
  const input = useRef<HTMLInputElement | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const ref = { campaignId: sheet.campaignId, characterId: sheet.id };
  const onError = (e: unknown) =>
    setProblem(e instanceof ORPCError && e.code === 'PORTRAIT_RULE' ? t('portraitBad') : errorMessage(e));
  const upload = useMutation(orpc.character.setPortrait.mutationOptions({ onSuccess: onSaved, onError }));
  const remove = useMutation(orpc.character.removePortrait.mutationOptions({ onSuccess: onSaved, onError }));

  async function pick(file: File | undefined) {
    setProblem(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setProblem(t('portraitBad'));
    if (file.size > MAX_INPUT_BYTES) return setProblem(t('portraitTooBig'));
    setWorking(true);
    try {
      upload.mutate({ ...ref, file: await toPortrait(file) });
    } catch {
      setProblem(t('portraitBad'));
    } finally {
      setWorking(false);
      if (input.current) input.current.value = '';
    }
  }

  const busy = working || upload.isPending || remove.isPending;
  return (
    <figure className="w-24 shrink-0 space-y-2 sm:w-40">
      <div
        className={`relative aspect-[4/5] overflow-hidden border border-rule-strong/70 bg-paper-sunken ${busy ? 'opacity-60' : ''}`}
      >
        {sheet.portraitUrl ? (
          <img
            src={sheet.portraitUrl}
            alt={t('portraitAlt', { name: sheet.name })}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-4">
            <Placeholder />
          </div>
        )}
      </div>
      {sheet.canEdit ? (
        <figcaption className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          <label className="cursor-pointer text-accent underline underline-offset-2 hover:text-accent-hover">
            {sheet.portraitUrl ? t('portraitChange') : t('portraitAdd')}
            <input
              ref={input}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </label>
          {sheet.portraitUrl ? (
            <button
              type="button"
              className="text-ink-muted underline underline-offset-2 hover:text-danger"
              disabled={busy}
              onClick={() => confirm(t('portraitRemoveConfirm')) && remove.mutate(ref)}
            >
              {t('portraitRemove')}
            </button>
          ) : null}
        </figcaption>
      ) : null}
      {problem ? (
        <p role="alert" className="text-xs text-danger">
          {problem}
        </p>
      ) : null}
    </figure>
  );
}
