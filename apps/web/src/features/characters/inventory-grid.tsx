'use client';

import { useMemo, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  CATEGORY_LABELS,
  GRIT_SLOT_IDS,
  MOUSE_LAYOUT,
  type SlotLayout,
  availableGritSlots,
  checkPlacement,
  entrySize,
  type AnySlotId,
  type InventoryContext,
  type InventoryDocument,
  type InventoryEntry,
  type SlotId,
} from '@mausritter/rules';
import { Badge, Button } from '@/shared/ui';

const SLOT_LABEL: Record<AnySlotId, string> = {
  mainPaw: 'Main paw',
  offPaw: 'Off paw',
  body1: 'Body',
  body2: 'Body',
  pack1: 'Pack',
  pack2: 'Pack',
  pack3: 'Pack',
  pack4: 'Pack',
  pack5: 'Pack',
  pack6: 'Pack',
  grit1: 'Grit',
  grit2: 'Grit',
  grit3: 'Grit',
};

export const CONDITION_LABEL: Record<string, string> = {
  exhausted: 'Exhausted',
  frightened: 'Frightened',
  hungry: 'Hungry',
  injured: 'Injured',
  drained: 'Drained',
  custom: 'Condition',
};

export const entryLabel = (e: InventoryEntry) =>
  e.kind === 'item' ? e.name : (e.label ?? CONDITION_LABEL[e.conditionKey] ?? e.conditionKey);

const CARRIED = 'carried';

/** Every placement the rules allow for an entry, used by the Move-to menu and to resolve drops. */
export function validPlacements(
  doc: InventoryDocument,
  entry: InventoryEntry,
  ctx: InventoryContext,
): AnySlotId[][] {
  const singles: AnySlotId[] = [...ctx.layout.slots, ...availableGritSlots(ctx.level)];
  const candidates: AnySlotId[][] =
    entrySize(entry) === 1 ? singles.map((s) => [s]) : ctx.layout.pairs.map(([a, b]) => [a, b]);
  return candidates.filter((slots) => checkPlacement(doc, entry, slots, ctx) === null);
}

function placementForDrop(
  doc: InventoryDocument,
  entry: InventoryEntry,
  slot: AnySlotId,
  ctx: InventoryContext,
): AnySlotId[] | null {
  return validPlacements(doc, entry, ctx).find((p) => p.includes(slot)) ?? null;
}

type Props = {
  /** Mice have 10 slots; hirelings 6 (HIRE-3). */
  layout?: SlotLayout;
  inventory: InventoryDocument;
  level: number;
  canEdit: boolean;
  onMove: (entryId: string, to: AnySlotId[]) => void;
  onUsage: (entryId: string, delta: number) => void;
  onRemove: (entryId: string) => void;
  onRejected: (message: string) => void;
};

export function InventoryGrid({
  layout = MOUSE_LAYOUT,
  inventory,
  level,
  canEdit,
  onMove,
  onUsage,
  onRemove,
  onRejected,
}: Props) {
  const ctx = useMemo<InventoryContext>(() => ({ layout, level }), [layout, level]);
  const packSlots = layout.slots.filter((s) => s.startsWith('pack'));
  const [selected, setSelected] = useState<string | null>(null);
  const sensors = useSensors(
    // Mouse drags start after a small move; touch drags need a short press, so swipes still scroll the page.
    // (PointerSensor would also capture touch and turn every swipe that starts on an item into a drag.)
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const occupant = (slot: AnySlotId) =>
    inventory.entries.find((e) => (e.slots as readonly string[]).includes(slot));
  const carried = inventory.entries.filter((e) => e.slots.length === 0);
  const grit = availableGritSlots(level);
  const selectedEntry = inventory.entries.find((e) => e.id === selected) ?? null;

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || !canEdit) return;
    const entry = inventory.entries.find((e) => e.id === active.id);
    if (!entry) return;
    if (over.id === CARRIED) {
      if (entry.slots.length > 0) onMove(entry.id, []);
      return;
    }
    const target = placementForDrop(inventory, entry, over.id as AnySlotId, ctx);
    if (!target) return onRejected(`${entryLabel(entry)} doesn’t fit there.`);
    if (target.join() !== entry.slots.join()) onMove(entry.id, target);
  }

  const slotProps = { occupant, canEdit, selected, onSelect: setSelected, onUsage };
  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="space-y-3">
        <Row label="Paws">
          <div className="grid grid-cols-2 gap-2">
            <Slot id="mainPaw" {...slotProps} />
            <Slot id="offPaw" {...slotProps} />
          </div>
        </Row>
        <Row label="Body">
          <div className="grid grid-cols-2 gap-2">
            <Slot id="body1" {...slotProps} />
            <Slot id="body2" {...slotProps} />
          </div>
        </Row>
        <Row label="Pack">
          <div className={`grid gap-2 ${packSlots.length > 2 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {packSlots.map((s) => (
              <Slot key={s} id={s} {...slotProps} />
            ))}
          </div>
        </Row>
        {grit.length > 0 ? (
          <Row label="Grit">
            <div className="grid grid-cols-3 gap-2">
              {GRIT_SLOT_IDS.slice(0, grit.length).map((s) => (
                <Slot key={s} id={s} {...slotProps} />
              ))}
            </div>
          </Row>
        ) : null}
        <CarriedArea entries={carried} {...slotProps} />
      </div>

      {selectedEntry ? (
        <EntryActions
          entry={selectedEntry}
          placements={canEdit ? validPlacements(inventory, selectedEntry, ctx) : []}
          canEdit={canEdit}
          onClose={() => setSelected(null)}
          onMove={(to) => {
            onMove(selectedEntry.id, to);
            setSelected(null);
          }}
          onUsage={(d) => onUsage(selectedEntry.id, d)}
          onRemove={() => {
            if (confirm(`Remove ${entryLabel(selectedEntry)}?`)) {
              onRemove(selectedEntry.id);
              setSelected(null);
            }
          }}
        />
      ) : null}
    </DndContext>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</div>
      {children}
    </div>
  );
}

type SlotProps = {
  id: AnySlotId;
  occupant: (slot: AnySlotId) => InventoryEntry | undefined;
  canEdit: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onUsage: (entryId: string, delta: number) => void;
};

function Slot({ id, occupant, canEdit, selected, onSelect, onUsage }: SlotProps) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !canEdit });
  const entry = occupant(id);
  const isContinuation = entry && entry.slots[0] !== id;
  return (
    <div
      ref={setNodeRef}
      aria-label={`${SLOT_LABEL[id]} slot${entry ? `: ${entryLabel(entry)}` : ', empty'}`}
      className={`min-h-[var(--slot-size,5.5rem)] rounded-[var(--radius-card)] border border-dashed p-1 transition-colors ${
        isOver ? 'border-accent bg-paper-sunken' : 'border-rule'
      }`}
    >
      {entry ? (
        isContinuation ? (
          <button
            type="button"
            onClick={() => onSelect(entry.id)}
            className="flex h-full w-full items-center justify-center rounded text-xs text-ink-muted"
          >
            ↳ {entryLabel(entry)}
          </button>
        ) : (
          <EntryCard
            entry={entry}
            canEdit={canEdit}
            selected={selected === entry.id}
            onSelect={onSelect}
            onUsage={onUsage}
          />
        )
      ) : (
        <span className="flex h-full items-center justify-center text-[10px] uppercase tracking-wide text-ink-muted/60">
          {SLOT_LABEL[id]}
        </span>
      )}
    </div>
  );
}

function CarriedArea({
  entries,
  ...rest
}: Omit<SlotProps, 'id' | 'occupant'> & { entries: InventoryEntry[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: CARRIED, disabled: !rest.canEdit });
  return (
    <div
      ref={setNodeRef}
      className={`rounded-[var(--radius-card)] border border-dashed p-2 ${isOver ? 'border-accent bg-paper-sunken' : 'border-rule'}`}
    >
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        Carried without a slot
      </div>
      {entries.length === 0 ? (
        <p className="text-xs text-ink-muted">
          Drop here to carry something beyond your slots (you’ll be encumbered).
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {entries.map((e) => (
            <EntryCard
              key={e.id}
              entry={e}
              canEdit={rest.canEdit}
              selected={rest.selected === e.id}
              onSelect={rest.onSelect}
              onUsage={rest.onUsage}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function EntryCard({
  entry,
  canEdit,
  selected,
  onSelect,
  onUsage,
}: {
  entry: InventoryEntry;
  canEdit: boolean;
  selected: boolean;
  onSelect: (id: string | null) => void;
  onUsage: (entryId: string, delta: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: entry.id,
    disabled: !canEdit,
  });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  const isCondition = entry.kind === 'condition';
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onSelect(selected ? null : entry.id)}
      className={`relative h-full cursor-pointer select-none rounded border bg-paper-raised p-1.5 text-left text-xs shadow-sm ${
        isCondition ? 'border-danger/60' : 'border-rule'
      } ${selected ? 'ring-2 ring-accent' : ''} ${isDragging ? 'z-10 opacity-80 shadow-lg' : ''}`}
    >
      <div className={`font-medium leading-tight ${isCondition ? 'text-danger' : ''}`}>
        {entryLabel(entry)}
      </div>
      {entry.kind === 'item' ? (
        <>
          <div className="mt-0.5 text-[10px] text-ink-muted">
            {entry.damage ?? (entry.armour ? `armour ${entry.armour}` : CATEGORY_LABELS[entry.category])}
          </div>
          <UsageDots
            used={entry.usage}
            max={entry.maxUsage}
            canEdit={canEdit}
            onSet={(n) => onUsage(entry.id, n - entry.usage)}
          />
        </>
      ) : (
        <div className="mt-0.5 text-[10px] text-ink-muted">condition</div>
      )}
    </div>
  );
}

function UsageDots({
  used,
  max,
  canEdit,
  onSet,
}: {
  used: number;
  max: number;
  canEdit: boolean;
  onSet: (n: number) => void;
}) {
  return (
    <div className="mt-0.5 flex" aria-label={`Usage ${used} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          type="button"
          disabled={!canEdit}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onSet(used >= i + 1 ? i : i + 1);
          }}
          aria-label={`Set usage to ${used >= i + 1 ? i : i + 1}`}
          // 20×24 px hit area around a 12 px dot, so it can be tapped on a phone.
          className="flex h-6 w-5 items-center justify-center disabled:cursor-default"
        >
          <span
            aria-hidden
            className={`h-3 w-3 rounded-full border border-ink-muted ${i < used ? 'bg-ink' : 'bg-transparent'}`}
          />
        </button>
      ))}
    </div>
  );
}

function placementLabel(slots: AnySlotId[]): string {
  if (slots.length === 0) return 'Carry without a slot';
  const names: Record<string, string> = {
    mainPaw: 'main paw',
    offPaw: 'off paw',
    body1: 'body 1',
    body2: 'body 2',
    grit1: 'grit 1',
    grit2: 'grit 2',
    grit3: 'grit 3',
  };
  return slots.map((s) => names[s] ?? s.replace('pack', 'pack ')).join(' + ');
}

function EntryActions({
  entry,
  placements,
  canEdit,
  onClose,
  onMove,
  onUsage,
  onRemove,
}: {
  entry: InventoryEntry;
  placements: AnySlotId[][];
  canEdit: boolean;
  onClose: () => void;
  onMove: (to: AnySlotId[]) => void;
  onUsage: (delta: number) => void;
  onRemove: () => void;
}) {
  const current = entry.slots.join();
  const elsewhere = placements.filter((p) => p.join() !== current);
  const options = entry.slots.length > 0 ? [[] as AnySlotId[], ...elsewhere] : elsewhere;
  return (
    <div
      className="mt-3 rounded-[var(--radius-card)] border border-accent bg-paper-raised p-3 text-sm"
      role="dialog"
      aria-label={entryLabel(entry)}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-display text-lg">{entryLabel(entry)}</div>
          {entry.kind === 'item' ? (
            <div className="text-xs text-ink-muted">
              {CATEGORY_LABELS[entry.category]} · {entry.size === 2 ? 'two slots' : 'one slot'}
              {entry.damage ? ` · ${entry.damage}` : ''}
              {entry.armour ? ` · armour ${entry.armour}` : ''} · usage {entry.usage}/{entry.maxUsage}
            </div>
          ) : (
            <Badge tone="warn">condition</Badge>
          )}
          {entry.kind === 'item' && entry.notes ? (
            <p className="mt-1 text-xs text-ink-muted">{entry.notes}</p>
          ) : null}
        </div>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onClose}>
          Close
        </Button>
      </div>
      {canEdit ? (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-xs text-ink-muted">
            Move to
            <select
              className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper px-2 py-1 text-sm text-ink"
              value=""
              onChange={(e) => {
                const option = options[Number(e.target.value)];
                if (option) onMove(option);
              }}
            >
              <option value="" disabled>
                Choose…
              </option>
              {options.map((p, i) => (
                <option key={p.join() || 'carry'} value={i}>
                  {placementLabel(p)}
                </option>
              ))}
            </select>
          </label>
          {entry.kind === 'item' ? (
            <>
              <Button
                variant="secondary"
                className="px-2 py-1 text-xs"
                onClick={() => onUsage(1)}
                disabled={entry.usage >= entry.maxUsage}
              >
                Mark usage
              </Button>
              <Button
                variant="secondary"
                className="px-2 py-1 text-xs"
                onClick={() => onUsage(-1)}
                disabled={entry.usage === 0}
              >
                Clear a dot
              </Button>
            </>
          ) : null}
          <Button variant="danger" className="px-2 py-1 text-xs" onClick={onRemove}>
            {entry.kind === 'condition' ? 'Clear condition' : 'Remove'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export type { SlotId };
