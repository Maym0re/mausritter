import { MAP_QUOTAS } from '@mausritter/contracts';
import { activeLocale } from '@/i18n/client';
import { translator } from '@/i18n/core';
import { map as mapMessages } from '@/i18n/messages/map';

/**
 * Downscale to at most 2048 px on the long side and re-encode as WebP before upload (ADR 0012). The server
 * still checks the bytes and the size. Used for map images and location maps.
 */
export async function shrinkImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob && blob.size <= MAP_QUOTAS.imageBytes)
      return new File([blob], 'map-image.webp', { type: 'image/webp' });
  }
  throw new Error(translator(mapMessages, activeLocale())('imageTooLarge'));
}
