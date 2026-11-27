'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { GeneratedDto, GeneratorInput } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText, PageTitle } from '@/shared/ui';

/** Quick generators (docs/rules/generators.md): GM-only, server-rolled, hidden in the log unless shared. */
export function GeneratorsPage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const [share, setShare] = useState(false);

  if (campaign.isPending) return <p className="text-ink-muted">Loading…</p>;
  if (campaign.data?.role !== 'gm') {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Generators are the GM’s tools</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          Back to the campaign
        </Link>
      </Card>
    );
  }
  const common = { campaignId, share };
  return (
    <div className="space-y-5">
      <PageTitle
        aside={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
            Share results with the table
          </label>
        }
      >
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · Generators
      </PageTitle>
      <p className="-mt-4 text-sm text-ink-muted">
        Every result goes to the campaign log: hidden from players unless you share it. Save the ones you keep
        as GM notes.
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <GeneratorCard
          {...common}
          title="Non-player mouse"
          help="Social position and pay, birthsign, appearance, quirk, wants, relationship."
          spec={{ kind: 'npc' }}
        />
        <SeedCard {...common} />
        <GeneratorCard
          {...common}
          title="Reaction (2d6)"
          help="How a creature greets the mice when it isn’t obvious."
          spec={{ kind: 'reaction' }}
        />
        <MoraleCard {...common} />
        <TreasureCard {...common} />
        <GeneratorCard
          {...common}
          title="Magic sword"
          help="d10 sword; 1-in-6 it is cursed."
          spec={{ kind: 'sword' }}
        />
        <GeneratorCard
          {...common}
          title="Spell (2d8)"
          help="A spell tablet found as loot."
          spec={{ kind: 'spell' }}
        />
        <GeneratorCard
          {...common}
          title="Tavern"
          help="Name and house specialty."
          spec={{ kind: 'tavern' }}
        />
        <GeneratorCard
          {...common}
          title="Mouse settlement"
          help="Size, governance, inhabitants, features, industry, event, tavern."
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
  return (
    <Card>
      <section aria-label={title} className="space-y-2">
        <h2 className="font-display text-xl">{title}</h2>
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
          {result ? 'Roll again' : 'Roll'}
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
                {save.isSuccess ? 'Saved to notes' : 'Save as GM note'}
              </Button>
              {result.log.hidden ? (
                <span className="text-xs text-ink-muted">hidden in the log</span>
              ) : (
                <span className="text-xs text-ink-muted">shared in the log</span>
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
  return (
    <GeneratorCard
      {...props}
      title="Adventure seed (d66)"
      help="A creature, its problem and a complication."
      spec={{ kind: 'seed', mode }}
    >
      <fieldset className="flex gap-3 text-sm">
        <legend className="sr-only">How to roll</legend>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name="seed-mode"
            checked={mode === 'across'}
            onChange={() => setMode('across')}
          />{' '}
          Read across one row
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="seed-mode" checked={mode === 'mixed'} onChange={() => setMode('mixed')} />{' '}
          Roll each column
        </label>
      </fieldset>
    </GeneratorCard>
  );
}

function MoraleCard(props: { campaignId: string; share: boolean }) {
  const [wil, setWil] = useState(7);
  const [advantage, setAdvantage] = useState(false);
  return (
    <GeneratorCard
      {...props}
      title="Morale (WIL save)"
      help="When outmatched, first taking critical damage, or seeing an ally flee or fall. Failure: it flees or surrenders."
      spec={{ kind: 'morale', wil, advantage }}
    >
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1.5">
          Creature’s WIL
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
          Advantage
        </label>
      </div>
    </GeneratorCard>
  );
}

function TreasureCard(props: { campaignId: string; share: boolean }) {
  const [bonuses, setBonuses] = useState(0);
  return (
    <GeneratorCard
      {...props}
      title="Treasure hoard"
      help="d20 twice, plus one for each true question."
      spec={{ kind: 'treasure', bonuses }}
    >
      <label className="flex items-center gap-2 text-sm">
        True questions (0–4)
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
