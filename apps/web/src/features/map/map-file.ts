import { ORPCError } from '@orpc/client';
import type { MapDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';

/** Save a Blob or data URL as a download. */
export function download(name: string, data: Blob | string) {
  const url = typeof data === 'string' ? data : URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fileSafe = (name: string) =>
  name
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'campaign';

/** B-060: download the map as a version-1 JSON file. */
export async function exportMapFile(campaignId: string, campaignName: string) {
  const file = await orpc.map.exportMap.call({ campaignId });
  download(
    `${fileSafe(campaignName)}.hexmap.json`,
    new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
  );
}

/** B-060: read a map file and import it, replacing the current map when there is one (after the caller confirms). */
export async function importMapFile(campaignId: string, picked: File, replace: boolean): Promise<MapDto> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await picked.text());
  } catch (error) {
    throw new Error('That file is not JSON. Choose a .hexmap.json file exported from a map.', {
      cause: error,
    });
  }
  try {
    return await orpc.map.importMap.call({ campaignId, file: parsed as never, replace });
  } catch (error) {
    if (error instanceof ORPCError && error.code === 'BAD_REQUEST') {
      const issue = (error.data as { issues?: Array<{ message?: string }> } | undefined)?.issues?.[0]
        ?.message;
      throw new Error(`That is not a valid map file${issue ? `: ${issue}` : ''}.`, { cause: error });
    }
    throw error;
  }
}
