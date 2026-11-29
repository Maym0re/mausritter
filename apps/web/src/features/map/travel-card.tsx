'use client';

import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { ClockPromptDto, HexDto, MapDto } from '@mausritter/contracts';
import { isAdjacent, planRoute, watchesToEnter } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText } from '@/shared/ui';
import { useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { game } from '@/i18n/messages/game';
import { map as mapMessages } from '@/i18n/messages/map';
import { PoorWeatherSaves } from './poor-weather-saves';

type T = Translator<typeof mapMessages>;

function describePrompt(t: T, p: ClockPromptDto): string {
  switch (p.type) {
    case 'encounter-check': {
      const reason = t(
        p.reason === 'site' ? 'reasonSite' : p.reason === 'morning' ? 'reasonMorning' : 'reasonEvening',
      );
      return p.count > 1
        ? t('promptEncounterTimes', { count: p.count, reason })
        : t('promptEncounter', { reason });
    }
    case 'light-usage':
      return p.count > 1 ? t('promptLightTimes', { count: p.count }) : t('promptLight');
    case 'new-day':
      return t('promptNewDay', { day: p.day });
  }
}

function travelError(t: T, error: unknown) {
  if (error instanceof ORPCError && error.code === 'TRAVEL_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'NOT_ADJACENT') return t('notAdjacent');
    if (rule === 'NO_PARTY') return t('noParty');
    if (rule === 'NOT_ON_MAP') return t('notOnMap');
  }
  return errorMessage(error);
}

/** GM travel controls for the selected hex (docs/rules/travel.md). */
export function TravelCard({ campaignId, map, hex }: { campaignId: string; map: MapDto; hex: HexDto }) {
  const t = useT(mapMessages);
  const tg = useT(game);
  const watchesText = (w: number) => t('watches', { count: w });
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
      <h3 className="font-heading text-lg">{t('partyAndTravel')}</h3>
      {!party ? (
        <>
          <p className="text-sm text-ink-muted">{t('partyNotOnMap')}</p>
          <Button
            variant="secondary"
            busy={place.isPending}
            onClick={() => place.mutate({ campaignId, hex: { q: hex.q, r: hex.r } })}
          >
            {t('placePartyHere')}
          </Button>
        </>
      ) : here ? (
        <>
          <p className="text-sm">{t('partyHere')}</p>
          <Button variant="secondary" busy={forage.isPending} onClick={() => forage.mutate({ campaignId })}>
            {t('forage')}
          </Button>
        </>
      ) : route ? (
        <>
          <p className="text-sm">
            {t('routeFrom', { count: route.path.length })} <strong>{watchesText(route.watches)}</strong>
            {route.path.some((h) => h.difficult) ? ` (${t('routeDifficult')})` : ''}.
          </p>
          <div className="flex flex-wrap gap-2">
            {isAdjacent(party, hex) ? (
              <Button
                busy={travel.isPending}
                onClick={() => travel.mutate({ campaignId, to: { q: hex.q, r: hex.r } })}
              >
                {t('travelHere', { watches: watchesText(watchesToEnter(hex)) })}
              </Button>
            ) : next ? (
              <Button
                busy={travel.isPending}
                onClick={() => travel.mutate({ campaignId, to: { q: next.q, r: next.r } })}
              >
                {t('travelStep', { watches: watchesText(watchesToEnter(next)) })}
              </Button>
            ) : null}
            <Button
              variant="ghost"
              busy={place.isPending}
              onClick={() => place.mutate({ campaignId, hex: { q: hex.q, r: hex.r } })}
            >
              {t('moveParty')}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-sm text-ink-muted">{t('noRoute')}</p>
      )}

      {travel.data ? (
        <div role="status" className="space-y-1 rounded-[var(--radius-card)] border border-rule p-2 text-sm">
          <p>
            {t(travel.data.difficult ? 'travelledDifficult' : 'travelled', {
              watches: watchesText(travel.data.watches),
              day: travel.data.state.clock.day,
              watch: tg('watchName', { name: tg(`watch.${travel.data.state.clock.watchName}`) }),
            })}
          </p>
          {travel.data.poorWeatherSaves ? (
            <p className="font-medium text-danger">
              {t('poorWeather', { count: travel.data.poorWeatherSaves })}
            </p>
          ) : null}
          {!travel.data.weatherKnown ? (
            <p className="text-warn">
              {t('weatherUnknown')}{' '}
              <Link href={`/c/${campaignId}/table`} className="underline">
                {t('rollWeather')}
              </Link>
              .
            </p>
          ) : null}
          {travel.data.prompts.length ? (
            <ul className="list-inside list-disc">
              {travel.data.prompts.map((p, i) => (
                <li key={i}>{describePrompt(t, p)}</li>
              ))}
            </ul>
          ) : null}
          {travel.data.poorWeatherSaves ? (
            <PoorWeatherSaves
              key={travel.submittedAt}
              campaignId={campaignId}
              count={travel.data.poorWeatherSaves}
            />
          ) : null}
        </div>
      ) : null}
      {forage.data ? (
        <p role="status" className="text-sm">
          {t('foragedFound')} <strong>{forage.data.rations}</strong>{' '}
          {t('foragedRations', { count: forage.data.rations })}
          {forage.data.prompts.length
            ? ` ${forage.data.prompts.map((p) => describePrompt(t, p)).join('; ')}.`
            : ''}
        </p>
      ) : null}
      <ErrorText>{error ? travelError(t, error) : null}</ErrorText>
    </Card>
  );
}
