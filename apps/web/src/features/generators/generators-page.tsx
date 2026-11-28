'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { GeneratedDto, GeneratorInput } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, PageTitle } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { common } from '@/i18n/messages/common';
import { tools } from '@/i18n/messages/tools';

/** Quick generators (docs/rules/generators.md): GM-only, server-rolled, hidden in the log unless shared. */
export function GeneratorsPage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const [share, setShare] = useState(false);
  const t = useT(tools);
  const tc = useT(common);

  if (campaign.isPending) return <p className="text-ink-muted">{tc('loading')}</p>;
  if (campaign.data?.role !== 'gm') {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('generatorsGmOnly')}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          {tc('backToCampaign')}
        </Link>
      </Card>
    );
  }
  const base = { campaignId, share };
  return (
    <div className="space-y-5">
      <PageTitle
        aside={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
            {t('shareResults')}
          </label>
        }
      >
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · {t('generators')}
      </PageTitle>
      <p className="-mt-4 text-sm text-ink-muted">{t('generatorsIntro')}</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <GeneratorCard {...base} title={t('npcTitle')} help={t('npcHelp')} spec={{ kind: 'npc' }} />
        <SeedCard {...base} />
        <GeneratorCard
          {...base}
          title={t('reactionTitle')}
          help={t('reactionHelp')}
          spec={{ kind: 'reaction' }}
        />
        <MoraleCard {...base} />
        <TreasureCard {...base} />
        <GeneratorCard {...base} title={t('swordTitle')} help={t('swordHelp')} spec={{ kind: 'sword' }} />
        <GeneratorCard {...base} title={t('spellTitle')} help={t('spellHelp')} spec={{ kind: 'spell' }} />
        <GeneratorCard {...base} title={t('tavernTitle')} help={t('tavernHelp')} spec={{ kind: 'tavern' }} />
        <GeneratorCard
          {...base}
          title={t('settlementTitle')}
          help={t('settlementHelp')}
          spec={{ kind: 'settlement' }}
        />
      </div>
    </div>
  );
}

function GeneratorCard({
  campaignId,
  share,
  title,
  help,
  spec,
  children,
}: {
  campaignId: string;
  share: boolean;
  title: string;
  help: string;
  spec: GeneratorInput;
  children?: ReactNode;
}) {
  const roll = useMutation(orpc.generators.roll.mutationOptions());
  const save = useMutation(orpc.notes.create.mutationOptions());
  const result: GeneratedDto | undefined = roll.data;
  const t = useT(tools);
  return (
    <Card>
      <section aria-label={title} className="space-y-2">
        <h2 className="font-heading text-xl">{title}</h2>
        <p className="text-xs text-ink-muted">{help}</p>
        {children}
        <Button
          variant="secondary"
          busy={roll.isPending}
          onClick={() => {
            save.reset();
            roll.mutate({ campaignId, generator: spec, share });
          }}
        >
          {result ? t('rollAgain') : t('roll')}
        </Button>
        {result ? (
          <div role="status" className="rounded-[var(--radius-card)] border border-rule p-3 text-sm">
            <p className="font-medium">{result.title}</p>
            <dl className="mt-1 space-y-1">
              {result.lines.map((l, i) => (
                <div key={i}>
                  <dt className="inline text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {l.label}:{' '}
                  </dt>
                  <dd className="inline">{l.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-2 flex items-center gap-2">
              <Button
                variant="ghost"
                className="px-2 py-1 text-xs"
                busy={save.isPending}
                disabled={save.isSuccess}
                onClick={() =>
                  save.mutate({
                    campaignId,
                    title: result.title.slice(0, 120),
                    body: result.text,
                    visibility: 'gm',
                  })
                }
              >
                {save.isSuccess ? t('savedToNotes') : t('saveAsGmNote')}
              </Button>
              {result.log.hidden ? (
                <span className="text-xs text-ink-muted">{t('hiddenInLog')}</span>
              ) : (
                <span className="text-xs text-ink-muted">{t('sharedInLog')}</span>
              )}
            </div>
          </div>
        ) : null}
        <ErrorText>
          {roll.error ? errorMessage(roll.error) : save.error ? errorMessage(save.error) : null}
        </ErrorText>
      </section>
    </Card>
  );
}

function SeedCard(props: { campaignId: string; share: boolean }) {
  const [mode, setMode] = useState<'across' | 'mixed'>('across');
  const t = useT(tools);
  return (
    <GeneratorCard {...props} title={t('seedTitle')} help={t('seedHelp')} spec={{ kind: 'seed', mode }}>
      <fieldset className="flex gap-3 text-sm">
        <legend className="sr-only">{t('howToRoll')}</legend>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name="seed-mode"
            checked={mode === 'across'}
            onChange={() => setMode('across')}
          />{' '}
          {t('readAcross')}
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="seed-mode" checked={mode === 'mixed'} onChange={() => setMode('mixed')} />{' '}
          {t('rollEachColumn')}
        </label>
      </fieldset>
    </GeneratorCard>
  );
}

function MoraleCard(props: { campaignId: string; share: boolean }) {
  const [wil, setWil] = useState(7);
  const [advantage, setAdvantage] = useState(false);
  const t = useT(tools);
  return (
    <GeneratorCard
      {...props}
      title={t('moraleTitle')}
      help={t('moraleHelp')}
      spec={{ kind: 'morale', wil, advantage }}
    >
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1.5">
          {t('creatureWil')}
          <input
            type="number"
            min={0}
            max={20}
            value={wil}
            onChange={(e) => setWil(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
            className="w-16 rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1"
          />
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={advantage} onChange={(e) => setAdvantage(e.target.checked)} />{' '}
          {t('advantage')}
        </label>
      </div>
    </GeneratorCard>
  );
}

function TreasureCard(props: { campaignId: string; share: boolean }) {
  const [bonuses, setBonuses] = useState(0);
  const t = useT(tools);
  return (
    <GeneratorCard
      {...props}
      title={t('treasureTitle')}
      help={t('treasureHelp')}
      spec={{ kind: 'treasure', bonuses }}
    >
      <label className="flex items-center gap-2 text-sm">
        {t('trueQuestions')}
        <select
          value={bonuses}
          onChange={(e) => setBonuses(Number(e.target.value))}
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1"
        >
          {[0, 1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </GeneratorCard>
  );
}
