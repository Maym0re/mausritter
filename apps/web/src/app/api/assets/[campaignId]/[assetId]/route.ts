import { z } from 'zod';
import { AppError, readMapAsset } from '@mausritter/server';
import { createContext } from '@/server/runtime';

export const dynamic = 'force-dynamic';

/**
 * Serves a map image (ADR 0012). Members only; players only get images visible to them on the map.
 * A hidden image answers exactly like a missing one (404).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ campaignId: string; assetId: string }> },
) {
  const { campaignId, assetId } = await params;
  if (!z.uuid().safeParse(campaignId).success || !z.uuid().safeParse(assetId).success) {
    return new Response('Not found', { status: 404 });
  }
  const ctx = await createContext(request);
  if (!ctx.userId) return new Response('Unauthorized', { status: 401 });
  try {
    const found = await readMapAsset({ ...ctx, userId: ctx.userId }, campaignId, assetId);
    const etag = `"${found.sha256}"`;
    const headers = {
      'content-type': found.contentType,
      'cache-control': 'private, max-age=3600',
      etag,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'",
    };
    if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
    return new Response(Buffer.from(found.data), { status: 200, headers });
  } catch (error) {
    if (error instanceof AppError && error.code === 'NOT_FOUND')
      return new Response('Not found', { status: 404 });
    throw error;
  }
}
