'use client';

import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { ClockPromptDto, HexDto, MapDto } from '@mausritter/contracts';
import { isAdjacent, planRoute, watchesToEnter } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText } from '@/shared/ui';

function describePrompt(p: ClockPromptDto): string {
  switch (p.type) {
    case 'encounter-check':
      return `Encounter check${p.count > 1 ? ` ×${p.count}` : ''} (${p.reason === 'site' ? 'every 3 Turns' : `start of the ${p.reason === 'morning' ? 'Morning' : 'Evening'} Watch`})`;
    case 'light-usage':
      return `Mark usage on lit torches and lanterns${p.count > 1 ? ` ×${p.count}` : ''}`;
    case 'new-day':
      return `Day ${p.day} begins: anyone who didn’t rest a Watch yesterday gains Exhausted; roll today’s weather`;
  }
}

function travelError(error: unknown) {
  if (error instanceof ORPCError && error.code === 'TRAVEL_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'NOT_ADJACENT') return 'The party can only travel to a neighbouring hex.';
    if (rule === 'NO_PARTY') return 'Place the party on the map first.';
    if (rule === 'NOT_ON_MAP') return 'That hex is not on the map.';
  }
  return errorMessage(error);
}

const watchesText = (w: number) => `${w} Watch${w === 1 ? '' : 'es'}`;

/** GM travel controls for the selected hex (docs/rules/travel.md). */
export function TravelCard({ campaignId, map, hex }: { campaignId: string; map: MapDto; hex: HexDto }) {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.map.get.key({ input: { campaignId } }) });
    void queryClient.invalidateQueries({ queryKey: orpc.play.state.key({ input: { campaignId } }) });
  };
  const place = useMutation(orpc.play.placeParty.mutationOptions({ onSuccess: refresh }));
  const travel = useMutation(orpc.play.travel.mutationOptions({ onSuccess: refresh }));
  const forage = useMutation(orpc.play.forage.mutationOptions({ onSuccess: refresh }));
  const party = map.party;
  const here = party?.q === hex.q && party.r === hex.r;
  const route = party && !here ? planRoute(map.hexes, party, hex) : null;
  const next = route?.path[0];
  const error = place.error ?? travel.error ?? forage.error;

  return (
    <Card className="space-y-2">
      <h3 className="font-display text-lg">Party and travel</h3>
      {!party ? (
        <>
          <p className="text-sm text-ink-muted">The party isn’t on the map yet.</p>
          <Button
            variant="secondary"
            busy={place.isPending}
            onClick={() => place.mutate({ campaignId, hex: { q: hex.q, r: hex.r } })}
          >
            Place the party here
          </Button>
        </>
      ) : here ? (
        <>
          <p className="text-sm">The party is here.</p>
          <Button variant="secondary" busy={forage.isPending} onClick={() => forage.mutate({ campaignId })}>
            Forage (1 Watch)
          </Button>
        </>
      ) : route ? (
        <>
          <p className="text-sm">
            Route from the party: {route.path.length} hex{route.path.length === 1 ? '' : 'es'},{' '}
            <strong>{watchesText(route.watches)}</strong>
            {route.path.some((h) => h.difficult) ? ' (includes difficult terrain)' : ''}.
          </p>
          <div className="flex flex-wrap gap-2">
            {isAdjacent(party, hex) ? (
              <Button
                busy={travel.isPending}
                onClick={() => travel.mutate({ campaignId, to: { q: hex.q, r: hex.r } })}
              >
                Travel here ({watchesText(watchesToEnter(hex))})
              </Button>
            ) : next ? (
              <Button
                busy={travel.isPending}
                onClick={() => travel.mutate({ campaignId, to: { q: next.q, r: next.r } })}
              >
                Travel one step ({watchesText(watchesToEnter(next))})
              </Button>
            ) : null}
            <Button
              variant="ghost"
              busy={place.isPending}
              onClick={() => place.mutate({ campaignId, hex: { q: hex.q, r: hex.r } })}
            >
              Move the party here (no time)
            </Button>
          </div>
        </>
      ) : (
        <p className="text-sm text-ink-muted">No route over known hexes from the party to here.</p>
      )}

      {travel.data ? (
        <div role="status" className="space-y-1 rounded-[var(--radius-card)] border border-rule p-2 text-sm">
          <p>
            Travelled {watchesText(travel.data.watches)}
            {travel.data.difficult ? ' through difficult terrain' : ''}. Now day {travel.data.state.clock.day}
            , {travel.data.state.clock.watchName} Watch.
          </p>
          {travel.data.poorWeatherSaves ? (
            <p className="font-medium text-danger">
              Poor weather: each mouse makes {travel.data.poorWeatherSaves} STR save
              {travel.data.poorWeatherSaves > 1 ? 's' : ''} or gains Exhausted.
            </p>
          ) : null}
          {!travel.data.weatherKnown ? (
            <p className="text-warn">
              Today’s weather isn’t rolled, so poor weather is unknown.{' '}
              <Link href={`/c/${campaignId}/table`} className="underline">
                Roll it on the table screen
              </Link>
              .
            </p>
          ) : null}
          {travel.data.prompts.length ? (
            <ul className="list-inside list-disc">
              {travel.data.prompts.map((p, i) => (
                <li key={i}>{describePrompt(p)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {forage.data ? (
        <p role="status" className="text-sm">
          Foraged for a Watch: found <strong>{forage.data.rations}</strong> use
          {forage.data.rations === 1 ? '' : 's'} of rations. Add them on a mouse’s sheet.
          {forage.data.prompts.length ? ` ${forage.data.prompts.map(describePrompt).join('; ')}.` : ''}
        </p>
      ) : null}
      <ErrorText>{error ? travelError(error) : null}</ErrorText>
    </Card>
  );
}
