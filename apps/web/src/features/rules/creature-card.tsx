import type { srd } from '@mausritter/rules';
import { Badge } from '@/shared/ui';

/** One SRD creature: stat block, abilities, wants and its d6 list. */
export function CreatureCard({ creature, children }: { creature: srd.Creature; children?: React.ReactNode }) {
  return (
    <article
      id={creature.key}
      aria-label={creature.name}
      className="scroll-mt-4 rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="font-display text-2xl">{creature.name}</h2>
        {creature.warband ? <Badge tone="warn">warband scale</Badge> : null}
      </div>
      <p className="mt-1 font-semibold tabular-nums">
        {creature.hp} HP · STR {creature.str} · DEX {creature.dex} · WIL {creature.wil}
        {creature.armour ? ` · Armour ${creature.armour}` : ''}
      </p>
      <dl className="mt-1 space-y-0.5 text-sm">
        {creature.attacks ? (
          <div>
            <dt className="inline font-semibold">Attacks: </dt>
            <dd className="inline">{creature.attacks}</dd>
          </div>
        ) : null}
        {creature.critical ? (
          <div>
            <dt className="inline font-semibold">Critical damage: </dt>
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
          <strong>Wants</strong> {creature.wants}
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
