import type { srd } from '@mausritter/rules';

/** Plain text of a section, for search. */
export function sectionText(section: srd.RefSection): string {
  return section.blocks
    .map((b) =>
      b.type === 'p' || b.type === 'h'
        ? b.text
        : b.type === 'table'
          ? [...b.header, ...b.rows.flat()].join(' ')
          : b.items.join(' '),
    )
    .join(' ')
    .replace(/\*/g, '');
}
