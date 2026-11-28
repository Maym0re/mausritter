import {
  cryptoRng,
  generateNpcMouse,
  generateSettlement,
  rollAdventureSeed,
  rollHoard,
  rollMagicSword,
  rollMorale,
  rollOnTable,
  rollSpellLoot,
  rollTavern,
  srd,
} from '@mausritter/rules';
import { campaignChannel, type GeneratedDto, type GeneratorSpec } from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import { fail } from '../../errors';
import { appendLog, findMember } from '../campaigns/repo';
import { getLogEntry } from '../play/log';

type Line = { label: string; value: string };
type Result = { title: string; lines: Line[] };

/** Each generator as display lines (docs/rules/generators.md). Rolled with the server's crypto RNG. */
function generate(input: GeneratorSpec): Result {
  const rng = cryptoRng();
  switch (input.kind) {
    case 'npc': {
      const n = generateNpcMouse(rng);
      return {
        title: `Mouse: ${n.socialPosition.toLowerCase()}, ${n.birthsign}`,
        lines: [
          {
            label: 'Social position',
            value: `${n.socialPosition} (asks ${n.payment}p for a service; ${n.paymentRoll})`,
          },
          { label: 'Birthsign', value: `${n.birthsign} (${n.disposition})` },
          { label: 'Appearance', value: n.appearance },
          { label: 'Quirk', value: n.quirk },
          { label: 'Wants', value: n.wants },
          { label: 'Relationship', value: n.relationship },
        ],
      };
    }
    case 'seed': {
      const s = rollAdventureSeed(rng, input.mode);
      return {
        title: `Adventure seed (${s.rolls.join(', ')})`,
        lines: [
          { label: 'Creature', value: s.creature },
          { label: 'Problem', value: s.problem },
          { label: 'Complication', value: s.complication },
        ],
      };
    }
    case 'reaction': {
      const { roll, value } = rollOnTable(srd.REACTIONS, rng);
      return {
        title: `Reaction ${roll}: ${value.label}`,
        lines: [{ label: value.label, value: value.prompt }],
      };
    }
    case 'morale': {
      const { save, holds } = rollMorale(rng, input.wil, input.advantage ? 'advantage' : 'normal');
      return {
        title: `Morale: ${holds ? 'holds' : 'flees or surrenders'}`,
        lines: [
          {
            label: 'WIL save',
            value: `rolled ${save.rolls.join(', ')} vs WIL ${input.wil}: ${holds ? 'stands its ground' : 'flees or surrenders'}`,
          },
        ],
      };
    }
    case 'treasure': {
      const hoard = rollHoard(rng, input.bonuses);
      return {
        title: `Treasure hoard (${hoard.length} × d20)`,
        lines: hoard.map((t, i) => ({
          label: `${i + 1}`,
          value: t.sword
            ? `${t.text}: ${t.sword.power}${t.sword.curse ? `. Curse: ${t.sword.curse.curse} (lifted by ${t.sword.curse.liftedBy.toLowerCase()})` : ''}`
            : t.text,
        })),
      };
    }
    case 'sword': {
      const s = rollMagicSword(rng);
      return {
        title: `Magic sword: ${s.name}${s.curse ? ' (cursed)' : ''}`,
        lines: [
          { label: 'Power', value: s.power },
          ...(s.curse
            ? [
                { label: 'Curse', value: s.curse.curse },
                { label: 'Lifted by', value: s.curse.liftedBy },
              ]
            : []),
        ],
      };
    }
    case 'spell': {
      const { roll, spell } = rollSpellLoot(rng);
      return {
        title: `Spell (${roll}): ${spell.name}`,
        lines: [
          { label: 'Effect', value: spell.effect },
          { label: 'Recharge', value: spell.recharge },
        ],
      };
    }
    case 'tavern': {
      const t = rollTavern(rng);
      return { title: t.name, lines: [{ label: 'Specialty', value: t.specialty }] };
    }
    case 'settlement': {
      const s = generateSettlement(rng);
      return {
        title: `${s.name} (${s.sizeLabel})`,
        lines: [
          { label: 'Governance', value: s.governance },
          { label: 'Inhabitants', value: s.inhabitants },
          {
            label: s.features.length > 1 ? 'Notable features' : 'Notable feature',
            value: s.features.join('; '),
          },
          { label: s.industries.length > 1 ? 'Industries' : 'Industry', value: s.industries.join('; ') },
          { label: 'Event', value: s.event },
          ...(s.tavern
            ? [{ label: 'Tavern', value: `${s.tavern.name}, known for ${s.tavern.specialty.toLowerCase()}` }]
            : []),
        ],
      };
    }
  }
}

export async function rollGenerator(
  ctx: AuthedCtx,
  input: { campaignId: string; generator: GeneratorSpec; share: boolean },
): Promise<GeneratedDto> {
  const member = (await findMember(ctx.db, input.campaignId, ctx.userId)) ?? fail('NOT_FOUND');
  if (member.role !== 'gm') fail('FORBIDDEN');
  const { title, lines } = generate(input.generator);
  const text = lines.map((l) => `${l.label}: ${l.value}`).join('\n');
  const audience = input.share ? 'all' : 'gm';
  const id = await ctx.db.transaction((tx) =>
    appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'generator',
      payload: {
        kind: input.generator.kind,
        title,
        summary: lines
          .map((l) => l.value)
          .join(' · ')
          .slice(0, 400),
      },
      visibility: audience,
      at: ctx.now(),
    }),
  );
  try {
    await ctx.realtime.publish(campaignChannel(input.campaignId, audience), {
      type: 'log.appended',
      campaignId: input.campaignId,
      id,
    });
  } catch (e) {
    console.error('realtime publish failed', { campaignId: input.campaignId, error: String(e) });
  }
  return {
    kind: input.generator.kind,
    title,
    lines,
    text,
    log: (await getLogEntry(ctx.db, id, ctx.locale))!,
  };
}
