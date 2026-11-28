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
import { useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { common } from '@/i18n/messages/common';
import { game } from '@/i18n/messages/game';
import { sheet } from '@/i18n/messages/sheet';

type GameT = Translator<typeof game>;

/** Slot group name shown on the slot (pack and grit slots are not numbered). */
function slotLabel(id: AnySlotId, tg: GameT): string {
  if (id.startsWith('pack')) return tg('pack');
  if (id.startsWith('grit')) return tg('grit');
  return tg(`slot.${id as 'mainPaw' | 'offPaw' | 'body1' | 'body2'}`);
}

export const entryLabel = (e: InventoryEntry, tg: GameT) =>
  e.kind === 'item' ? e.name : (e.label ?? tg(`condition.${e.conditionKey}`));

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
  /** Other characters an item can be handed to (INV-GIVE-1). */
  giveTargets?: ReadonlyArray<{ id: string; name: string }>;
  onGive?: (entryId: string, toCharacterId: string) => void;
  /** Roll a weapon's damage die into the campaign log; the latest result is shown in the item panel. */
  onRollDamage?: (itemName: string, die: string) => void;
  lastRoll?: string | null;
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
  giveTargets = [],
  onGive,
  onRollDamage,
  lastRoll = null,
}: Props) {
  const t = useT(sheet);
  const tg = useT(game);
  const ctx = useMemo<InventoryContext>(() => ({ layout, level }), [layout, level]);
  const packSlots = layout.slots.filter((s) => s.startsWith('pack'));
  const [selected, setSelected] = useState<string | null>(null);
  // While an item is dragged, the slots it can go to are highlighted (and the others dimmed).
  const [dragging, setDragging] = useState<string | null>(null);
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

  const draggedEntry = inventory.entries.find((e) => e.id === dragging) ?? null;
  const targets = useMemo(
    () =>
      draggedEntry
        ? new Set(validPlacements(inventory, draggedEntry, ctx).flatMap((p) => p as string[]))
        : null,
    [draggedEntry, inventory, ctx],
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    setDragging(null);
    if (!over || !canEdit) return;
    const entry = inventory.entries.find((e) => e.id === active.id);
    if (!entry) return;
    if (over.id === CARRIED) {
      if (entry.slots.length > 0) onMove(entry.id, []);
      return;
    }
    const target = placementForDrop(inventory, entry, over.id as AnySlotId, ctx);
    if (!target) return onRejected(t('doesNotFit', { entry: entryLabel(entry, tg) }));
    if (target.join() !== entry.slots.join()) onMove(entry.id, target);
  }

  const slotProps = { occupant, canEdit, selected, onSelect: setSelected, onUsage, targets };
  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragging(String(active.id))}
      onDragCancel={() => setDragging(null)}
      onDragEnd={onDragEnd}
    >
      <div className="space-y-4">
        {/* Laid out like the printed sheet: paws, body, then the pack, each with how quickly its items come to hand. */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-[1fr_1fr_3fr]">
          <Zone label={tg('paws')} hint={t('zonePaws')}>
            <div className="grid grid-rows-2 gap-1.5">
              <Slot id="mainPaw" {...slotProps} />
              <Slot id="offPaw" {...slotProps} />
            </div>
          </Zone>
          <Zone label={tg('body')} hint={t('zoneBody')}>
            <div className="grid grid-rows-2 gap-1.5">
              <Slot id="body1" {...slotProps} />
              <Slot id="body2" {...slotProps} />
            </div>
          </Zone>
          <div className="col-span-2 md:col-span-1">
            <Zone label={tg('pack')} hint={t('zonePack')}>
              <div
                className={`grid grid-rows-2 gap-1.5 ${packSlots.length > 2 ? 'grid-flow-col grid-cols-3' : 'grid-cols-1'}`}
              >
                {packSlots.map((s) => (
                  <Slot key={s} id={s} {...slotProps} />
                ))}
              </div>
            </Zone>
          </div>
        </div>
        {grit.length > 0 ? (
          <Zone label={tg('grit')} hint={t('zoneGrit')}>
            <div className="grid grid-cols-3 gap-1.5 md:grid-cols-5">
              {GRIT_SLOT_IDS.slice(0, grit.length).map((s) => (
                <Slot key={s} id={s} {...slotProps} />
              ))}
            </div>
          </Zone>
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
          giveTargets={giveTargets}
          onGive={
            onGive
              ? (to) => {
                  onGive(selectedEntry.id, to);
                  setSelected(null);
                }
              : undefined
          }
          onRollDamage={onRollDamage}
          lastRoll={lastRoll}
          onRemove={() => {
            if (confirm(t('removeConfirm', { entry: entryLabel(selectedEntry, tg) }))) {
              onRemove(selectedEntry.id);
              setSelected(null);
            }
          }}
        />
      ) : null}
    </DndContext>
  );
}

/** INV-GIVE-1: hand the item to another character. */
function GiveTo({
  targets,
  onGive,
}: {
  targets: ReadonlyArray<{ id: string; name: string }>;
  onGive: (toCharacterId: string) => void;
}) {
  const t = useT(sheet);
  const [to, setTo] = useState('');
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-rule pt-2">
      <label className="text-xs text-ink-muted">
        {t('giveTo')}
        <select
          className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper px-2 py-1 text-sm text-ink"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        >
          <option value="">{t('choose')}</option>
          {targets.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <Button variant="secondary" className="px-2 py-1 text-xs" disabled={!to} onClick={() => onGive(to)}>
        {t('give')}
      </Button>
    </div>
  );
}

function Zone({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <div className="mb-1 font-heading text-sm font-bold tracking-wide">{label}</div>
      {children}
      <div className="mt-1 text-[11px] leading-snug text-ink-muted">{hint}</div>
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
  /** Slots the dragged item may go to; null when nothing is being dragged. */
  targets: Set<string> | null;
};

function Slot({ id, occupant, canEdit, selected, onSelect, onUsage, targets }: SlotProps) {
  const t = useT(sheet);
  const tg = useT(game);
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !canEdit });
  const entry = occupant(id);
  const isContinuation = entry && entry.slots[0] !== id;
  return (
    <div
      ref={setNodeRef}
      aria-label={
        entry
          ? t('slotFilled', { slot: slotLabel(id, tg), entry: entryLabel(entry, tg) })
          : t('slotEmpty', { slot: slotLabel(id, tg) })
      }
      className={`min-h-[var(--slot-size,5.5rem)] rounded-[2px] border p-1 transition-colors ${
        isOver
          ? 'border-accent bg-cream/40 ring-2 ring-accent'
          : targets
            ? targets.has(id)
              ? 'border-accent border-dashed bg-cream/20'
              : 'border-rule opacity-50'
            : 'border-rule-strong/70'
      }`}
    >
      {entry ? (
        isContinuation ? (
          <button
            type="button"
            onClick={() => onSelect(entry.id)}
            className="flex h-full w-full items-center justify-center rounded text-xs text-ink-muted"
          >
            ↳ {entryLabel(entry, tg)}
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
          {slotLabel(id, tg)}
        </span>
      )}
    </div>
  );
}

function CarriedArea({
  entries,
  targets,
  ...rest
}: Omit<SlotProps, 'id' | 'occupant'> & { entries: InventoryEntry[] }) {
  const t = useT(sheet);
  const { setNodeRef, isOver } = useDroppable({ id: CARRIED, disabled: !rest.canEdit });
  return (
    <div
      ref={setNodeRef}
      className={`rounded-[2px] border border-dashed p-2 transition-colors ${isOver ? 'border-accent bg-cream/40' : targets ? 'border-accent' : 'border-rule'}`}
    >
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        {t('carriedWithoutSlot')}
      </div>
      {entries.length === 0 ? (
        <p className="text-xs text-ink-muted">{t('carriedEmpty')}</p>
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
  const t = useT(sheet);
  const tg = useT(game);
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
      className={`relative h-full cursor-grab touch-manipulation select-none rounded-[2px] border bg-paper p-1.5 text-left text-xs transition-shadow active:cursor-grabbing ${
        isCondition ? 'border-danger/70' : 'border-rule'
      } ${selected ? 'ring-2 ring-accent' : 'hover:border-ink-muted'} ${isDragging ? 'z-10 shadow-lg ring-2 ring-accent' : ''}`}
    >
      <div className={`text-sm font-medium leading-tight ${isCondition ? 'text-danger' : ''}`}>
        {entryLabel(entry, tg)}
      </div>
      {entry.kind === 'item' ? (
        <>
          <div className="mt-0.5 text-[10px] text-ink-muted">
            {entry.damage ??
              (entry.armour ? t('armourValue', { armour: entry.armour }) : t(`category.${entry.category}`))}
          </div>
          <UsageDots
            used={entry.usage}
            max={entry.maxUsage}
            canEdit={canEdit}
            onSet={(n) => onUsage(entry.id, n - entry.usage)}
          />
        </>
      ) : (
        <div className="mt-0.5 text-[10px] text-ink-muted">{t('conditionLower')}</div>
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
  const t = useT(sheet);
  return (
    <div className="mt-0.5 flex" aria-label={t('usageOf', { used, max })}>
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
          aria-label={t('setUsage', { count: used >= i + 1 ? i : i + 1 })}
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

const PLACE_NAMES = ['mainPaw', 'offPaw', 'body1', 'body2', 'grit1', 'grit2', 'grit3'] as const;

function placementLabel(slots: AnySlotId[], t: Translator<typeof sheet>): string {
  if (slots.length === 0) return t('carryWithoutSlot');
  return slots
    .map((s) => {
      const named = PLACE_NAMES.find((n) => n === s);
      if (named) return t(`place.${named}`);
      return s.startsWith('pack') ? t('placePack', { n: s.slice('pack'.length) }) : s;
    })
    .join(' + ');
}

function EntryActions({
  entry,
  placements,
  canEdit,
  onClose,
  onMove,
  onUsage,
  onRemove,
  giveTargets,
  onGive,
  onRollDamage,
  lastRoll,
}: {
  entry: InventoryEntry;
  placements: AnySlotId[][];
  canEdit: boolean;
  onClose: () => void;
  onMove: (to: AnySlotId[]) => void;
  onUsage: (delta: number) => void;
  onRemove: () => void;
  giveTargets: ReadonlyArray<{ id: string; name: string }>;
  onGive?: (toCharacterId: string) => void;
  onRollDamage?: (itemName: string, die: string) => void;
  lastRoll: string | null;
}) {
  const t = useT(sheet);
  const tc = useT(common);
  const tg = useT(game);
  const current = entry.slots.join();
  const elsewhere = placements.filter((p) => p.join() !== current);
  const options = entry.slots.length > 0 ? [[] as AnySlotId[], ...elsewhere] : elsewhere;
  return (
    <div
      className="mt-3 rounded-[var(--radius-card)] border border-accent bg-paper-raised p-3 text-sm"
      role="dialog"
      aria-label={entryLabel(entry, tg)}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-heading text-lg">{entryLabel(entry, tg)}</div>
          {entry.kind === 'item' ? (
            <div className="text-xs text-ink-muted">
              {t(`category.${entry.category}`)} · {entry.size === 2 ? t('twoSlots') : t('oneSlot')}
              {entry.damage ? ` · ${entry.damage}` : ''}
              {entry.armour ? t('armourPart', { armour: entry.armour }) : ''}
              {t('usagePart', { used: entry.usage, max: entry.maxUsage })}
            </div>
          ) : (
            <Badge tone="warn">{t('conditionLower')}</Badge>
          )}
          {entry.notes ? <p className="mt-1 text-xs text-ink-muted">{entry.notes}</p> : null}
        </div>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onClose}>
          {t('close')}
        </Button>
      </div>
      {canEdit ? (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-xs text-ink-muted">
            {t('moveTo')}
            <select
              className="mt-1 block rounded-[var(--radius-card)] border border-rule bg-paper px-2 py-1 text-sm text-ink"
              value=""
              onChange={(e) => {
                const option = options[Number(e.target.value)];
                if (option) onMove(option);
              }}
            >
              <option value="" disabled>
                {t('choose')}
              </option>
              {options.map((p, i) => (
                <option key={p.join() || 'carry'} value={i}>
                  {placementLabel(p, t)}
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
                {t('markUsage')}
              </Button>
              <Button
                variant="secondary"
                className="px-2 py-1 text-xs"
                onClick={() => onUsage(-1)}
                disabled={entry.usage === 0}
              >
                {t('clearDot')}
              </Button>
            </>
          ) : null}
          <Button variant="danger" className="px-2 py-1 text-xs" onClick={onRemove}>
            {entry.kind === 'condition' ? t('clearCondition') : tc('remove')}
          </Button>
        </div>
      ) : null}
      {canEdit && entry.kind === 'item' && entry.damage && onRollDamage ? (
        <div className="mt-3 border-t border-rule pt-2">
          <p className="text-xs text-ink-muted">{t('attackHint')}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {entry.damage.split('/').map((die, i) => (
              <Button
                key={die + i}
                variant="secondary"
                className="px-2 py-1 text-xs"
                onClick={() => onRollDamage(entry.name, die)}
              >
                {entry.damage!.includes('/')
                  ? t(i === 0 ? 'rollDamageOnePaw' : 'rollDamageBothPaws', { die })
                  : t('rollDamage', { die })}
              </Button>
            ))}
            {lastRoll ? (
              <span role="status" className="text-sm font-semibold">
                {lastRoll}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      {canEdit && entry.kind === 'item' && onGive && giveTargets.length ? (
        <GiveTo targets={giveTargets} onGive={onGive} />
      ) : null}
    </div>
  );
}

export type { SlotId };
