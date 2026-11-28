import type { srd } from '@mausritter/rules';
import { Badge } from '@/shared/ui';
import { getT } from '@/i18n/server';
import { rules } from '@/i18n/messages/rules';

/** One SRD creature: stat block, abilities, wants and its d6 list. Labels are translated; SRD text is not. */
export async function CreatureCard({
  creature,
  children,
}: {
  creature: srd.Creature;
  children?: React.ReactNode;
}) {
  const t = await getT(rules);
  return (
    <article
      id={creature.key}
      aria-label={creature.name}
      className="scroll-mt-4 rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="font-heading text-2xl">{creature.name}</h2>
        {creature.warband ? <Badge tone="warn">{t('warbandScale')}</Badge> : null}
      </div>
      <p className="mt-1 font-semibold tabular-nums">
        {t('stats', { hp: creature.hp, str: creature.str, dex: creature.dex, wil: creature.wil })}
        {creature.armour ? ` · ${t('armour', { armour: creature.armour })}` : ''}
      </p>
      <dl className="mt-1 space-y-0.5 text-sm">
        {creature.attacks ? (
          <div>
            <dt className="inline font-semibold">{t('attacks')} </dt>
            <dd className="inline">{creature.attacks}</dd>
          </div>
        ) : null}
        {creature.critical ? (
          <div>
            <dt className="inline font-semibold">{t('criticalDamage')} </dt>
            <dd className="inline">{creature.critical}</dd>
          </div>
        ) : null}
        {creature.abilities.map((a) => (
          <div key={a}>
            <dd>{a}</dd>
          </div>
        ))}
      </dl>
      {creature.wants ? (
        <p className="mt-2 text-sm">
          <strong>{t('wants')}</strong> {creature.wants}
        </p>
      ) : null}
      <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        {creature.variantTitle} (d6)
      </h3>
      <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm">
        {creature.variants.map((v, i) => (
          <li key={i}>
            {v.name ? <strong>{v.name}</strong> : null}
            {v.name ? ' — ' : ''}
            {v.text}
          </li>
        ))}
      </ol>
      {children}
    </article>
  );
}
