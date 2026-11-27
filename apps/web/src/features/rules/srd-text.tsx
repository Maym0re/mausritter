import type { ReactNode } from 'react';
import type { srd } from '@mausritter/rules';

/** Renders the SRD's inline **bold** and *italic* markers; everything else is plain text. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={i} className="font-semibold text-ink">
            {part.slice(2, -2)}
          </strong>
        ) : part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
          <em key={i}>{part.slice(1, -1)}</em>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

/** Renders transcribed SRD blocks. `cell` can annotate table cells (e.g. mark poor weather); `col` is 0-based. */
export function Blocks({
  blocks,
  cell,
}: {
  blocks: readonly srd.RefBlock[];
  cell?: (text: string, col: number) => ReactNode | null;
}) {
  return (
    <div className="space-y-3 leading-relaxed">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'h':
            return b.level <= 3 ? (
              <h3 key={i} className="pt-2 font-display text-xl">
                <Inline text={b.text} />
              </h3>
            ) : (
              <h4 key={i} className="pt-1 text-sm font-semibold uppercase tracking-wide text-ink-muted">
                <Inline text={b.text} />
              </h4>
            );
          case 'p':
            return (
              <p key={i}>
                <Inline text={b.text} />
              </p>
            );
          case 'ul':
          case 'ol': {
            const List = b.type;
            return (
              <List key={i} className={`space-y-1 pl-5 ${b.type === 'ul' ? 'list-disc' : 'list-decimal'}`}>
                {b.items.map((item, j) => (
                  <li key={j}>
                    <Inline text={item} />
                  </li>
                ))}
              </List>
            );
          }
          case 'table':
            return (
              <div key={i} className="overflow-x-auto rounded-[var(--radius-card)] border border-rule">
                <table className="w-full text-left text-sm">
                  <thead className="bg-paper-sunken text-xs uppercase tracking-wide text-ink-muted">
                    <tr>
                      {b.header.map((h, j) => (
                        <th key={j} scope="col" className="px-3 py-2 font-semibold">
                          <Inline text={h} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, r) => (
                      <tr key={r} className="border-t border-rule align-top">
                        {row.map((c, j) => (
                          <td
                            key={j}
                            className={`px-3 py-1.5 ${j === 0 ? 'whitespace-nowrap tabular-nums' : ''}`}
                          >
                            {cell?.(c, j) ?? <Inline text={c} />}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}

export function SrdAttribution() {
  return (
    <p className="mt-10 border-t border-rule pt-4 text-xs text-ink-muted">
      Rules text from the Mausritter System Reference Document 2.3 by Losing Games and Isaac Williams,
      licensed under CC BY 4.0. Transcribed without changes except that links were reduced to their text.
    </p>
  );
}
