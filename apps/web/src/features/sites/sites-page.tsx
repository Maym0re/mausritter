'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, Field, Input, PageTitle } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';

/** Adventure sites (docs/rules/adventure-sites.md): GM prep generated from the SRD toolbox. */
export function SitesPage({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const isGm = campaign.data?.role === 'gm';
  const sites = useQuery({ ...orpc.sites.list.queryOptions({ input: { campaignId } }), enabled: isGm });
  const map = useQuery({ ...orpc.map.get.queryOptions({ input: { campaignId } }), enabled: isGm });
  useCampaignEvents(campaignId);
  const [name, setName] = useState('');
  const [rooms, setRooms] = useState(6);
  const [seed, setSeed] = useState('');
  const [hexKey, setHexKey] = useState(params.get('hex') ?? '');
  const generate = useMutation(
    orpc.sites.generate.mutationOptions({ onSuccess: (s) => router.push(`/c/${campaignId}/sites/${s.id}`) }),
  );

  if (campaign.isPending) return <p className="text-ink-muted">Loading…</p>;
  if (!isGm) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Adventure sites are the GM’s prep</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          Back to the campaign
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageTitle>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data!.name}
        </Link>{' '}
        · Adventure sites
      </PageTitle>
      <Card>
        <form
          className="space-y-3"
          aria-label="Generate a site"
          onSubmit={(e) => {
            e.preventDefault();
            const [q, r] = hexKey ? hexKey.split(',').map(Number) : [];
            generate.mutate({
              campaignId,
              name: name.trim(),
              rooms,
              ...(seed.trim() ? { seed: seed.trim() } : {}),
              hex: hexKey ? { q: q!, r: r! } : null,
            });
          }}
        >
          <h2 className="font-display text-xl">Generate a site</h2>
          <p className="text-sm text-ink-muted">
            Rolls a theme (history, denizens, secret) and stocks each room with the SRD tables: type,
            creature, treasure and the room’s detail. Everything can be rerolled or edited afterwards.
          </p>
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <Field label="Name" htmlFor="site-name">
              <Input
                id="site-name"
                value={name}
                maxLength={80}
                required
                placeholder="e.g. The Old Mill"
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Rooms" htmlFor="site-rooms">
              <Input
                id="site-rooms"
                type="number"
                min={1}
                max={30}
                value={rooms}
                onChange={(e) => setRooms(Number(e.target.value))}
              />
            </Field>
            <Field label="Seed (optional)" htmlFor="site-seed">
              <Input
                id="site-seed"
                value={seed}
                maxLength={40}
                placeholder="random"
                onChange={(e) => setSeed(e.target.value)}
              />
            </Field>
          </div>
          {map.data?.hexes.length ? (
            <label className="block text-xs text-ink-muted">
              On the map
              <select
                value={hexKey}
                onChange={(e) => setHexKey(e.target.value)}
                className="mt-1 block w-full max-w-sm rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1.5 text-sm text-ink"
              >
                <option value="">Not placed</option>
                {map.data.hexes.map((h) => (
                  <option key={`${h.q},${h.r}`} value={`${h.q},${h.r}`}>
                    Hex {h.q},{h.r}
                    {h.name ? ` · ${h.name}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <ErrorText>{generate.error ? errorMessage(generate.error) : null}</ErrorText>
          <Button
            type="submit"
            busy={generate.isPending}
            disabled={!name.trim() || !(rooms >= 1 && rooms <= 30)}
          >
            Generate site
          </Button>
        </form>
      </Card>

      {sites.data?.length ? (
        <ul className="space-y-2" aria-label="Sites">
          {sites.data.map((s) => (
            <li key={s.id}>
              <Link
                href={`/c/${campaignId}/sites/${s.id}`}
                className="block rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 hover:border-accent"
              >
                <span className="font-display text-xl">{s.name}</span>
                <span className="block text-sm text-ink-muted">
                  {s.construction} · {s.roomCount} room{s.roomCount === 1 ? '' : 's'}
                  {s.hex ? ` · ${s.hex.label}` : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : sites.isSuccess ? (
        <p className="text-sm text-ink-muted">No sites yet.</p>
      ) : null}
    </div>
  );
}
