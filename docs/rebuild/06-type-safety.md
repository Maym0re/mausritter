# 06 — End-to-end type-safety strategy

## 1. Principles

1. **One source of truth per category of data, not one type for everything.** DB rows, domain state, API DTOs and UI view models have different jobs. They may look alike, but they should not be the same type.
2. **Validate at trust boundaries, trust inside them.** Runtime validation where data enters a process (HTTP input, JSONB read, env, localStorage, file import, third-party responses). Plain TypeScript everywhere else.
3. **No schema-derived code generation committed to the repo.** Types are inferred (`z.infer`, Drizzle `$inferSelect`) at compile time. The only generated artefacts are SQL migration files, which are reviewed and committed.
4. **Mapping is explicit and boring.** One `toXDto(row)` function per projection, unit-tested. No spreading ORM objects into responses.
5. **Errors are part of the contract.** Every command declares its error codes, so the client can switch on them.

## 2. Approaches compared

| Approach | Source of truth | Runtime validation | Codegen | FE↔BE coupling | Verdict |
|---|---|---|---|---|---|
| Shared TS interfaces only | Hand-written `.d.ts` | None | No | Low | ❌ The current situation, basically: types are claims |
| ORM-generated types/schemas exported to the client (current Prisma + zod generator) | DB schema | Possible, unused | Heavy | **High**: the DB shape *is* the API | ❌ Leaks persistence, wrong for input and output, 40k lines |
| Schema-first Zod contracts in a shared package | Zod schemas | Yes, both sides | No | Low (via the contract package) | ✅ Foundation |
| tRPC (router-first) | Server router + Zod inputs | Inputs only (outputs inferred) | No | Medium: the client imports the server's router *type* | ✅ Viable fallback |
| **oRPC contract-first** | Contract package (Zod in/out + error map) | Inputs and outputs (output validation optional) | No (OpenAPI optional) | **Low**: server implements the contract, client consumes it | ✅ **Chosen** |
| OpenAPI + generated client | YAML/JSON spec or server annotations | Server side | Yes | Low | ❌ Ceremony without benefit for a single TS client |
| Next.js server actions | Function signatures | Manual (Zod inside each action) | No | High: UI imports server functions directly | ❌ Not as the main path: weak error typing and a second mutation path next to the RPC layer |

## 3. Sources of truth

| Category | Source of truth | Lives in | Validated at runtime? | Notes |
|---|---|---|---|---|
| Game concepts (slots, conditions, inventory document, attributes, table entries) | **TS types + Zod schemas in `rules`** | `packages/rules` | When crossing a boundary (API input, JSONB read) | Domain-first: the rules package defines what an inventory *is* |
| SRD reference data | **`as const` data modules** | `packages/rules/src/srd` | Unit tests check completeness (e.g. every d20 face covered) | Never in the DB |
| Persistence | **Drizzle table definitions** | `packages/server/src/db/schema` | Postgres constraints; JSONB parsed with the `rules` schema on read | Server-internal. Row types never leave `repo.ts`/`projections.ts` |
| API (commands, queries, DTOs, errors) | **oRPC contract with Zod** | `packages/contracts` | Server: every input (strict objects), optionally outputs in dev/test. Client: trusts the typed response (same deploy) | Intent-shaped inputs, role-shaped outputs |
| Real-time events | Zod discriminated union | `packages/contracts/events.ts` | Client parses each SSE message (Upstash Realtime validates with the same Zod schema) | Small: `{type, campaignId, id, version}` |
| UI view models | Plain TS types | `apps/web/src/features/*` | No | Derived from DTOs (`useMemo`/`select` in queries) |
| Configuration | Zod `EnvSchema` | `packages/server/src/env.ts` | At startup, fail fast | |

## 4. Rules for writing schemas

* **Create, update, response are different schemas.**
  * *Create/command inputs* contain only what the user decides (`name`, `background choice`, `to: SlotId[]`), never ids the server assigns, timestamps, owners or versions (except `expectedVersion` where optimistic concurrency applies).
  * *Updates* are **intent commands** (`moveInventoryEntry`, `applyDamage`, `renameCharacter`). Where a form genuinely edits several fields, use one `updateCharacterDetails` command whose schema is an explicit `.pick()` of editable fields. Never pass a generic object to the ORM (audit C1).
  * *Responses* are projections: `CharacterSheetDto` (owner/GM), `CharacterSummaryDto` (party view), `HexPlayerDto` vs `HexGmDto`.
* Use `z.strictObject` for inputs so unknown keys are rejected rather than silently stripped.
* Constrain everything that has a natural limit: string lengths, integer ranges (`attribute: z.int().min(0).max(20)`; level ≤ 20 is a *soft* domain rule, the hard limit is just sanity), array sizes (`entries.max(40)`).
* IDs: UUID strings with brand types for readability (`type CharacterId = string & { readonly __brand: 'CharacterId' }`), created through schema transforms at the boundary. Don't over-brand: ids and money-like numbers only.
* Dates cross the wire as ISO strings (`z.iso.datetime()`); the client converts when it actually needs `Date`.
* Domain constraints that span fields (e.g. "slots of an entry are distinct and free") live in `rules` functions, **not** in Zod refinements. Zod checks shape; `rules` checks meaning. This keeps one place for each rule and good error codes.

## 5. Evolution

* Web and server ship in **one Vercel deployment from one commit**, so the contract never has to support two client versions for long. Additive changes are free; breaking changes are just refactors that the compiler drives across both apps.
* The only skew is a stale browser tab. The server sends `X-App-Version`; the client compares on every response and shows "A new version is available — reload" on mismatch.
* JSONB documents carry `schemaVersion`. Upgrades are pure functions in `rules` (`upgradeInventory(v1) → v2`) applied on read, with a test per upgrade; a background job can rewrite rows later.
* If a third-party client ever appears (Discord bot, mobile), generate OpenAPI from the oRPC contract at that point, not before.

## 6. Errors

```ts
// packages/contracts/src/errors.ts — shared error data shapes
export const VersionConflict = z.object({ currentVersion: z.int() });
export const RuleViolation = z.object({ rule: z.string(), message: z.string(), details: z.record(z.string(), z.unknown()).optional() });
```

* Domain functions return `Result<T, RuleError>`, where `RuleError` is a discriminated union (`{ code: 'SLOT_OCCUPIED', slot } | { code: 'INVALID_PLACEMENT', reason } …`).
* Each procedure declares the subset of error codes it can return; the server maps `RuleError` → typed oRPC error. Anything unexpected is a 500 with a correlation id, logged and sent to Sentry, never with internal details.
* The client narrows with `isDefinedError(error)` and switches on `error.code`. A central interceptor handles `UNAUTHORIZED` (redirect to login), `FORBIDDEN` and network errors (toast + retry).

## 7. Worked example: moving an item in a mouse's inventory

The user drags *Torches* from `pack3` into `offPaw`.

```mermaid
sequenceDiagram
  actor Player
  participant C as InventoryGrid (dnd-kit drop)
  participant S as useMoveEntry (TanStack mutation)
  participant R as rules.moveEntry (client copy)
  participant API as oRPC client
  participant P as server: moveInventoryEntry
  participant DB as Postgres
  participant BUS as realtime channel (SSE)
  Player->>C: drop on offPaw
  C->>S: move(entryId, ['offPaw'])
  S->>R: moveEntry(sheet.inventory, entryId, ['offPaw'])
  R-->>S: ok(newInventory)  (or err SLOT_OCCUPIED → shake + message, no request)
  S->>S: onMutate: optimistic cache update
  S->>API: character.moveInventoryEntry({campaignId, characterId, entryId, to, expectedVersion})
  API->>P: POST /rpc (validated against contract)
  P->>DB: BEGIN, then SELECT … FOR UPDATE
  P->>P: policy.editCharacter(member, row)
  P->>P: rules.moveEntry(row.inventory, …) on latest state
  P->>DB: UPDATE character (inventory, version+1) and INSERT campaign_log
  P->>DB: COMMIT
  P->>BUS: {type:'character.updated', id, version}
  P-->>API: CharacterSheetDto
  API-->>S: onSuccess: set cache to server DTO (server wins)
  BUS-->>S: (other clients) invalidate sheet query if version > cached
```

### 7.1 `packages/rules` — the meaning

```ts
// packages/rules/src/inventory/schema.ts
export const SlotIdSchema = z.enum(SLOT_IDS);
export const ItemEntrySchema = z.strictObject({
  id: z.string().min(1).max(40), kind: z.literal('item'),
  catalogKey: z.string().max(60).optional(),
  name: z.string().min(1).max(60),
  category: z.enum(['weapon', 'armour', 'ammo', 'light', 'ration', 'spell', 'gear', 'treasure', 'other']),
  size: z.union([z.literal(1), z.literal(2)]),
  usage: z.int().min(0).max(6), maxUsage: z.int().min(1).max(6),
  damage: z.enum(['d4', 'd6', 'd6/d8', 'd8', 'd10']).optional(), armour: z.int().min(0).max(3).optional(),
  spellKey: z.string().optional(), value: z.int().min(0).optional(), notes: z.string().max(500).optional(),
  slots: z.array(SlotIdSchema).max(2),
});
export const ConditionEntrySchema = z.strictObject({ /* … */ });
export const InventoryDocumentSchema = z.strictObject({
  schemaVersion: z.literal(1),
  entries: z.array(z.discriminatedUnion('kind', [ItemEntrySchema, ConditionEntrySchema])).max(40),
});
export type InventoryDocument = z.infer<typeof InventoryDocumentSchema>;

// packages/rules/src/inventory/move.ts
export type InventoryError =
  | { code: 'ENTRY_NOT_FOUND' }
  | { code: 'SLOT_COUNT_MISMATCH'; expected: 0 | 1 | 2 }
  | { code: 'SLOT_OCCUPIED'; slot: SlotId; by: EntryId }
  | { code: 'INVALID_PLACEMENT'; reason: 'not-adjacent' | 'condition-in-grit-only' | 'grit-full' };

export function moveEntry(doc: InventoryDocument, entryId: EntryId, to: SlotId[], layout = MOUSE_LAYOUT)
  : Result<InventoryDocument, InventoryError> {
  const entry = doc.entries.find(e => e.id === entryId);
  if (!entry) return err({ code: 'ENTRY_NOT_FOUND' });
  const size = entry.kind === 'item' ? entry.size : 1;
  if (to.length !== 0 && to.length !== size) return err({ code: 'SLOT_COUNT_MISMATCH', expected: size });
  for (const slot of to) {
    const occupant = occupantOf(doc, slot);
    if (occupant && occupant.id !== entryId) return err({ code: 'SLOT_OCCUPIED', slot, by: occupant.id });
  }
  if (size === 2 && to.length === 2 && !layout.areValidPair(to[0], to[1]))     // e.g. pack1+pack2, mainPaw+offPaw, offPaw+body1 (light armour)
    return err({ code: 'INVALID_PLACEMENT', reason: 'not-adjacent' });
  return ok({ ...doc, entries: doc.entries.map(e => (e.id === entryId ? { ...e, slots: to } : e)) as InventoryDocument['entries'] });
}
```

Property tests (fast-check) assert, for any sequence of valid moves: no slot holds two entries, entry count is unchanged, and `isEncumbered` equals `occupiedOrOverflowing > capacity`.

### 7.2 `packages/contracts` — the API

```ts
// packages/contracts/src/character.ts
import { oc } from '@orpc/contract';
export const MoveInventoryEntryInput = z.strictObject({
  campaignId: CampaignIdSchema, characterId: CharacterIdSchema,
  entryId: z.string().min(1).max(40), to: z.array(SlotIdSchema).max(2),
  expectedVersion: z.int().min(0),
});
export const CharacterSheetDto = z.object({
  id: CharacterIdSchema, version: z.int(), name: z.string(), status: CharacterStatusSchema,
  attributes: z.object({ str: AttrDto, dex: AttrDto, wil: AttrDto }), hp: AttrDto,
  pips: z.int(), xp: z.int(), level: z.int(),
  inventory: InventoryDocumentSchema,                    // reused from rules: it IS the shared concept
  derived: z.object({ encumbered: z.boolean(), freeSlots: z.int(), gritCapacity: z.int() }),
  gmNotes: z.string().optional(),                        // present only in the GM projection
});
export const characterContract = {
  moveInventoryEntry: oc
    .input(MoveInventoryEntryInput)
    .output(CharacterSheetDto)
    .errors({
      SLOT_OCCUPIED: { data: z.object({ slot: SlotIdSchema }) },
      INVALID_PLACEMENT: { data: z.object({ reason: z.string() }) },
      VERSION_CONFLICT: { data: VersionConflict },
      NOT_FOUND: {}, FORBIDDEN: {},
    }),
  // getSheet, applyDamage, rest, addEntry, removeEntry, markUsage, …
};
```

### 7.3 `packages/server` — authority

```ts
// apps/web/src/app/rpc/[[...rest]]/route.ts — the only place Next.js touches the API
import { RPCHandler } from '@orpc/server/fetch';
import { router, createContext } from '@mausritter/server';
const handler = new RPCHandler(router);
async function handle(request: Request) {
  const { response } = await handler.handle(request, { prefix: '/rpc', context: await createContext(request) });
  return response ?? new Response('Not found', { status: 404 });
}
export { handle as GET, handle as POST };
```

```ts
// packages/server/src/modules/characters/procedures.ts
export const moveInventoryEntry = implement(contract.character.moveInventoryEntry)
  .use(requireMember)                                     // ctx.member from campaignId
  .handler(({ input, context, errors }) => characterService.moveEntry(context, input, errors));

// packages/server/src/modules/characters/service.ts
export async function moveEntry(ctx: Ctx, input: MoveInventoryEntryInput, errors: Errors<'moveInventoryEntry'>) {
  const result = await ctx.db.transaction(async (tx) => {
    const row = await characterRepo.lockById(tx, input.campaignId, input.characterId);   // parses inventory JSONB with InventoryDocumentSchema
    if (!row) throw errors.NOT_FOUND();
    if (!can.editCharacter(ctx.member, row)) throw errors.FORBIDDEN();
    if (row.version !== input.expectedVersion) throw errors.VERSION_CONFLICT({ data: { currentVersion: row.version } });
    const moved = rules.moveEntry(row.inventory, input.entryId, input.to);
    if (!moved.ok) throw toRpcError(errors, moved.error);                                  // SLOT_OCCUPIED → errors.SLOT_OCCUPIED({data:{slot}})
    const saved = await characterRepo.saveInventory(tx, row.id, moved.value, row.version + 1);
    await logRepo.append(tx, { campaignId: row.campaignId, type: 'inventory.moved', actor: ctx.member.userId, characterId: row.id,
                               payload: { entryId: input.entryId, to: input.to } });
    return saved;
  });
  // after commit; a failed publish is logged, not fatal (clients converge on next refetch)
  await ctx.realtime.publish(`campaign:${result.campaignId}`, { type: 'character.updated', id: result.id, version: result.version });
  return projections.toSheetDto(result, ctx.member);                                        // drops gmNotes for non-GM
}
```

```ts
// packages/server/src/db/schema/character.ts (Drizzle)
export const character = pgTable('character', {
  id: uuid().primaryKey().defaultRandom(),
  campaignId: uuid().notNull().references(() => campaign.id, { onDelete: 'cascade' }),
  ownerUserId: text().references(() => user.id, { onDelete: 'set null' }),
  // … attributes, hp, pips …
  inventory: jsonb().$type<InventoryDocument>().notNull(),
  version: integer().notNull().default(0),
}, (t) => [index().on(t.campaignId), check('attr_non_negative', sql`${t.str} >= 0 AND ${t.dex} >= 0 AND ${t.wil} >= 0`)]);
```

### 7.4 `apps/web` — the UI (React + TanStack Query)

```tsx
// apps/web/src/features/character/use-move-entry.ts
export function useMoveEntry(campaignId: CampaignId, characterId: CharacterId) {
  const qc = useQueryClient();
  const key = orpc.character.getSheet.queryKey({ input: { campaignId, characterId } });
  return useMutation(orpc.character.moveInventoryEntry.mutationOptions({
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<CharacterSheetDto>(key);
      if (prev) {
        const preview = moveEntry(prev.inventory, input.entryId, input.to);   // same rules function as the server
        if (preview.ok) qc.setQueryData(key, { ...prev, inventory: preview.value });
      }
      return { prev };
    },
    onError: (error, _input, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);                          // roll back
      if (isDefinedError(error) && error.code === 'VERSION_CONFLICT') return qc.invalidateQueries({ queryKey: key });
      showRpcError(error);
    },
    onSuccess: (sheet) => qc.setQueryData(key, sheet),                        // server wins
  }));
}

// apps/web/src/features/character/inventory-grid.tsx (excerpt)
const sheet = useSuspenseQuery(orpc.character.getSheet.queryOptions({ input: { campaignId, characterId } })).data;
const move = useMoveEntry(campaignId, characterId);
const slots = useMemo(() => toSlotGrid(sheet.inventory), [sheet.inventory]);  // UI view model
function onDragEnd(entryId: string, to: SlotId[]) {
  const preview = moveEntry(sheet.inventory, entryId, to);                     // instant feedback, no round-trip
  if (!preview.ok) return showInventoryError(preview.error);
  move.mutate({ campaignId, characterId, entryId, to, expectedVersion: sheet.version });
}
```

What this achieves:

* **One meaning, one place:** `moveEntry` decides validity on both sides. `InventoryDocumentSchema` describes the shape everywhere: DB JSONB, API DTO, client state.
* **No DB leakage:** `character` row types never leave the server module, and `gmNotes` exists in the DTO only for the GM projection.
* **Typed failure paths:** `SLOT_OCCUPIED` and `VERSION_CONFLICT` are compile-time-known codes on the client.
* **Zero generated files.**

## 8. What not to do

* Don't derive API schemas from DB tables (`drizzle-zod` for *inputs* is tempting, but it reintroduces "DB shape = API shape"). It is acceptable in tests or internal admin scripts.
* Don't validate the same data three times in one request. Validate once at the edge; inside, rely on types.
* Don't use `as` casts on `fetch` results anywhere. The typed client is the only way the web app talks to the server.
