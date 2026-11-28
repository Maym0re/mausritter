import { sql } from 'drizzle-orm';
import type { CreatureInfo, InventoryDocument, SiteDocument } from '@mausritter/rules';
import {
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** Binary column. Sent as a Buffer (a Uint8Array), which PGlite and node-postgres-style drivers both accept. */
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array | string }>({
  dataType: () => 'bytea',
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) =>
    typeof value === 'string'
      ? new Uint8Array(Buffer.from(value.startsWith('\\x') ? value.slice(2) : value, 'hex'))
      : new Uint8Array(value),
});

// ---------- Identity (shape required by Better Auth; ids are strings it generates)

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: ts('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: ts('access_token_expires_at'),
    refreshTokenExpiresAt: ts('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Better Auth rate-limit counters, kept in Postgres so limits hold across serverless instances. */
export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

// ---------- Campaigns (docs/rebuild/04 §7)

export const campaign = pgTable(
  'campaign',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    description: text('description'),
    season: text('season').notNull().default('spring'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    version: integer('version').notNull().default(0),
    /** Session clock (docs/rules/time.md): total Turns elapsed and the current exploration mode. */
    elapsedTurns: integer('elapsed_turns').notNull().default(0),
    /** Where the party is on the hex map (TRAVEL-1), or null before it is placed. */
    partyQ: integer('party_q'),
    partyR: integer('party_r'),
    clockMode: text('clock_mode').notNull().default('site'),
    /** Weather rolled for `weatherDay` (null until first rolled). */
    weatherDay: integer('weather_day'),
    weatherText: text('weather_text'),
    weatherPoor: boolean('weather_poor').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('campaign_clock', sql`${t.elapsedTurns} >= 0 and ${t.clockMode} in ('site', 'wilderness')`),
    check('campaign_party_hex', sql`(${t.partyQ} is null) = (${t.partyR} is null)`),
    check('campaign_name_length', sql`char_length(${t.name}) between 1 and 80`),
    check(
      'campaign_description_length',
      sql`${t.description} is null or char_length(${t.description}) <= 2000`,
    ),
    check('campaign_season', sql`${t.season} in ('spring', 'summer', 'autumn', 'winter')`),
  ],
);

export const campaignMember = pgTable(
  'campaign_member',
  {
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    joinedAt: ts('joined_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.userId] }),
    index('campaign_member_user_idx').on(t.userId),
    check('campaign_member_role', sql`${t.role} in ('gm', 'player')`),
  ],
);

export const campaignInvite = pgTable(
  'campaign_invite',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    /** sha256 of the token; the raw token is shown once and never stored. */
    tokenHash: text('token_hash').notNull().unique(),
    role: text('role').notNull().default('player'),
    expiresAt: ts('expires_at').notNull(),
    maxUses: integer('max_uses'),
    uses: integer('uses').notNull().default(0),
    revokedAt: ts('revoked_at'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('campaign_invite_campaign_idx').on(t.campaignId),
    check('campaign_invite_role', sql`${t.role} in ('gm', 'player')`),
    check(
      'campaign_invite_uses',
      sql`${t.uses} >= 0 and (${t.maxUses} is null or ${t.uses} <= ${t.maxUses})`,
    ),
  ],
);

/** Append-only campaign log: dice rolls, rule events, membership changes. Ordered by id. */
export const campaignLog = pgTable(
  'campaign_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    at: ts('at').notNull().defaultNow(),
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    visibility: text('visibility').notNull().default('all'),
  },
  (t) => [
    index('campaign_log_campaign_idx').on(t.campaignId, t.id),
    check('campaign_log_visibility', sql`${t.visibility} in ('all', 'gm')`),
  ],
);

/**
 * A mouse or a hireling (docs/rebuild/04 §7.3–7.4). Inventory is a validated JSONB document. A hireling is owned by
 * its employer's player and keeps a link to the employing mouse (set to null if that mouse is deleted).
 */
export const character = pgTable(
  'character',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    ownerUserId: text('owner_user_id').references(() => user.id, { onDelete: 'set null' }),
    kind: text('kind').notNull().default('mouse'),
    status: text('status').notNull().default('active'),
    name: text('name').notNull(),
    background: text('background'),
    birthsign: text('birthsign'),
    disposition: text('disposition'),
    coat: text('coat'),
    physicalDetail: text('physical_detail'),
    str: integer('str').notNull(),
    strMax: integer('str_max').notNull(),
    dex: integer('dex').notNull(),
    dexMax: integer('dex_max').notNull(),
    wil: integer('wil').notNull(),
    wilMax: integer('wil_max').notNull(),
    hp: integer('hp').notNull(),
    hpMax: integer('hp_max').notNull(),
    pips: integer('pips').notNull().default(0),
    xp: integer('xp').notNull().default(0),
    level: integer('level').notNull().default(1),
    hirelings: jsonb('hirelings').$type<string[]>().notNull().default([]),
    employerId: uuid('employer_id').references((): AnyPgColumn => character.id, { onDelete: 'set null' }),
    /** SRD hireling type key (e.g. "torchbearer") and wage per day in pips, for kind = 'hireling'. */
    hirelingType: text('hireling_type'),
    /** For kind = 'npc': the creature's armour, attacks, critical damage, wants and variant (BEAST-1…3). */
    creature: jsonb('creature').$type<CreatureInfo>(),
    wage: integer('wage'),
    inventory: jsonb('inventory').$type<InventoryDocument>().notNull(),
    notes: text('notes').notNull().default(''),
    gmNotes: text('gm_notes').notNull().default(''),
    /** The character's portrait (ADR 0012 asset store); removing the asset clears it. */
    portraitAssetId: uuid('portrait_asset_id').references((): AnyPgColumn => asset.id, {
      onDelete: 'set null',
    }),
    version: integer('version').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('character_campaign_idx').on(t.campaignId),
    check('character_kind', sql`${t.kind} in ('mouse', 'hireling', 'npc')`),
    check(
      'character_hireling_fields',
      sql`${t.kind} <> 'hireling' or (${t.hirelingType} is not null and ${t.wage} is not null and ${t.wage} >= 0)`,
    ),
    index('character_employer_idx').on(t.employerId),
    check('character_npc_creature', sql`${t.kind} <> 'npc' or ${t.creature} is not null`),
    check('character_status', sql`${t.status} in ('active', 'incapacitated', 'dead')`),
    check('character_name_length', sql`char_length(${t.name}) between 1 and 60`),
    check(
      'character_scores',
      sql`${t.str} between 0 and ${t.strMax} and ${t.dex} between 0 and ${t.dexMax} and ${t.wil} between 0 and ${t.wilMax} and ${t.hp} between 0 and ${t.hpMax}`,
    ),
    check('character_level', sql`${t.level} between 1 and 20`),
  ],
);

/**
 * A mouse's savings in a settlement's bank (docs/rules/purse.md, BANK-1). `label` keeps the settlement's name, so
 * the account survives the settlement being removed (e.g. when the map is replaced).
 */
export const bankAccount = pgTable(
  'bank_account',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id')
      .notNull()
      .references(() => character.id, { onDelete: 'cascade' }),
    settlementId: uuid('settlement_id').references((): AnyPgColumn => settlement.id, {
      onDelete: 'set null',
    }),
    label: text('label').notNull(),
    pips: integer('pips').notNull().default(0),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('bank_account_settlement_idx').on(t.characterId, t.settlementId),
    check('bank_account_pips', sql`${t.pips} >= 0`),
  ],
);

/** One line of a character's pip ledger: every change to its purse or bank, with the balance after it. */
export const pipEntry = pgTable(
  'pip_entry',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id')
      .notNull()
      .references(() => character.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    /** Change to the purse (negative when pips leave it). */
    delta: integer('delta').notNull(),
    purseAfter: integer('purse_after').notNull(),
    /** Change to a bank account, for deposits and withdrawals. */
    bankDelta: integer('bank_delta').notNull().default(0),
    bankAccountId: uuid('bank_account_id').references(() => bankAccount.id, { onDelete: 'set null' }),
    /** The bank's name when it happened, so the line reads the same if the account goes. */
    bankLabel: text('bank_label'),
    fee: integer('fee').notNull().default(0),
    xp: integer('xp').notNull().default(0),
    otherCharacterId: uuid('other_character_id').references((): AnyPgColumn => character.id, {
      onDelete: 'set null',
    }),
    otherName: text('other_name'),
    note: text('note').notNull().default(''),
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    at: ts('at').notNull(),
  },
  (t) => [index('pip_entry_character_idx').on(t.characterId, t.id)],
);

/** One hexcrawl map per campaign (MVP). */
export const hexMap = pgTable('hex_map', {
  id: uuid('id').primaryKey().defaultRandom(),
  campaignId: uuid('campaign_id')
    .notNull()
    .unique()
    .references(() => campaign.id, { onDelete: 'cascade' }),
  seed: text('seed'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Campaign-scoped settlements (the old app's settlements were global — audit H6). */
export const settlement = pgTable(
  'settlement',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    size: text('size').notNull(),
    sizeLabel: text('size_label').notNull(),
    governance: text('governance').notNull(),
    inhabitants: text('inhabitants').notNull(),
    features: jsonb('features').$type<string[]>().notNull().default([]),
    industries: jsonb('industries').$type<string[]>().notNull().default([]),
    event: text('event').notNull(),
    tavern: jsonb('tavern').$type<{ name: string; specialty: string } | null>(),
    notes: text('notes').notNull().default(''),
    gmNotes: text('gm_notes').notNull().default(''),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('settlement_campaign_idx').on(t.campaignId)],
);

export const hex = pgTable(
  'hex',
  {
    mapId: uuid('map_id')
      .notNull()
      .references(() => hexMap.id, { onDelete: 'cascade' }),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    terrain: text('terrain').notNull(),
    name: text('name'),
    landmark: text('landmark'),
    detail: text('detail'),
    settlementId: uuid('settlement_id').references(() => settlement.id, { onDelete: 'set null' }),
    revealed: boolean('revealed').notNull().default(false),
    /** TRAVEL-1: difficult terrain (streams, roads, rocks, hills…) takes two Watches to cross. */
    difficult: boolean('difficult').notNull().default(false),
    playerNotes: text('player_notes').notNull().default(''),
    gmNotes: text('gm_notes').notNull().default(''),
    version: integer('version').notNull().default(0),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.mapId, t.q, t.r] }),
    check('hex_terrain', sql`${t.terrain} in ('countryside', 'forest', 'river', 'human-town')`),
    check('hex_coords', sql`abs(${t.q}) <= 200 and abs(${t.r}) <= 200`),
  ],
);

export const authSchema = { user, session, account, verification, rateLimit };
// ---------- Map annotations (docs/rules/hexcrawl.md, ADR 0012)

/** Uploaded binary (map images). Stored in Postgres for now behind the asset-store port (ADR 0012). */
export const asset = pgTable(
  'asset',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    uploaderUserId: text('uploader_user_id').references(() => user.id, { onDelete: 'set null' }),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    sha256: text('sha256').notNull(),
    /** The bytes, when stored in Postgres (ADR 0012); null when they live in object storage (ADR 0016). */
    data: bytea('data'),
    /** The object's key in object storage (ADR 0016); null when the bytes are in `data`. */
    storageKey: text('storage_key'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('asset_campaign_idx').on(t.campaignId),
    check('asset_content_type', sql`${t.contentType} in ('image/png', 'image/jpeg', 'image/webp')`),
    check('asset_bytes_somewhere', sql`${t.data} is not null or ${t.storageKey} is not null`),
  ],
);

/**
 * Objects to delete from object storage. A trigger adds a row whenever an asset row that points at storage is
 * deleted (also by cascade), in the same transaction, so a rolled-back change never loses an object; the objects
 * are removed later, outside any transaction (assets/store.ts `sweepTombstones`).
 */
export const blobTombstone = pgTable('blob_tombstone', {
  key: text('key').primaryKey(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

/** A marker or an image on the hex map. Positions are in hex units (axialToPixel with size 1). */
export const mapObject = pgTable(
  'map_object',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mapId: uuid('map_id')
      .notNull()
      .references(() => hexMap.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    x: doublePrecision('x').notNull(),
    y: doublePrecision('y').notNull(),
    visibility: text('visibility').notNull().default('gm'),
    icon: text('icon'),
    label: text('label'),
    assetId: uuid('asset_id').references(() => asset.id, { onDelete: 'cascade' }),
    /** Image width in hex units; height follows the image's aspect ratio. */
    width: doublePrecision('width'),
    version: integer('version').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('map_object_map_idx').on(t.mapId),
    check('map_object_kind', sql`${t.kind} in ('marker', 'image')`),
    check('map_object_visibility', sql`${t.visibility} in ('all', 'gm')`),
    check(
      'map_object_shape',
      sql`(${t.kind} = 'marker' and ${t.icon} is not null and ${t.assetId} is null) or (${t.kind} = 'image' and ${t.assetId} is not null and ${t.width} is not null)`,
    ),
  ],
);

/**
 * The encounter card the GM is showing the table (docs/design/tabletop.md): at most one per campaign.
 * `content` is a snapshot (CardContent in contracts); `assetId` is the portrait it shows, which members may
 * then load while the card is up.
 */
export const shownCard = pgTable('shown_card', {
  campaignId: uuid('campaign_id')
    .primaryKey()
    .references(() => campaign.id, { onDelete: 'cascade' }),
  id: uuid('id').notNull(),
  content: jsonb('content').$type<Record<string, unknown>>().notNull(),
  caption: text('caption'),
  assetId: uuid('asset_id').references(() => asset.id, { onDelete: 'set null' }),
  shownAt: ts('shown_at').notNull(),
});

/**
 * Where a mouse stands on the hex map when it has split off from the party (docs/design/tabletop.md).
 * No row means the mouse is with the party token. Positions are in hex units, like map objects.
 */
export const mapToken = pgTable(
  'map_token',
  {
    characterId: uuid('character_id')
      .primaryKey()
      .references(() => character.id, { onDelete: 'cascade' }),
    mapId: uuid('map_id')
      .notNull()
      .references(() => hexMap.id, { onDelete: 'cascade' }),
    x: doublePrecision('x').notNull(),
    y: doublePrecision('y').notNull(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('map_token_map_idx').on(t.mapId)],
);

// ---------- Adventure sites (docs/rules/adventure-sites.md)

/** GM prep: a generated adventure site (theme, stocked rooms, encounter table), optionally placed on a hex. */
export const adventureSite = pgTable(
  'adventure_site',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    seed: text('seed').notNull(),
    hexQ: integer('hex_q'),
    hexR: integer('hex_r'),
    document: jsonb('document').$type<SiteDocument>().notNull(),
    version: integer('version').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('adventure_site_campaign_idx').on(t.campaignId),
    check('adventure_site_name_length', sql`char_length(${t.name}) between 1 and 80`),
    check('adventure_site_hex', sql`(${t.hexQ} is null) = (${t.hexR} is null)`),
  ],
);

/** A room's place on a location map, in fractions of the image (0–1), and whether players may see it. */
export type LocationPin = { x: number; y: number; revealed: boolean };

/**
 * The location map of an adventure site (docs/design/tabletop.md): one uploaded image, room pins aligned with
 * the site document's rooms (null = not placed), and whether players may open it.
 */
export const siteLocation = pgTable('site_location', {
  siteId: uuid('site_id')
    .primaryKey()
    .references(() => adventureSite.id, { onDelete: 'cascade' }),
  assetId: uuid('asset_id')
    .notNull()
    .references(() => asset.id, { onDelete: 'cascade' }),
  shared: boolean('shared').notNull().default(false),
  pins: jsonb('pins').$type<Array<LocationPin | null>>().notNull().default([]),
  /** Fog of war over the picture: one '1' (hidden) or '0' per grid cell, row by row; null = no fog. */
  fogCells: text('fog_cells'),
  /** The picture as players get it while there is fog: rendered with the fog by the GM's browser. */
  playerAssetId: uuid('player_asset_id').references(() => asset.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(0),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Where a mouse stands on a site's location map (fractions of the image). No row: not on that map. */
export const siteToken = pgTable(
  'site_token',
  {
    siteId: uuid('site_id')
      .notNull()
      .references(() => adventureSite.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id')
      .notNull()
      .references(() => character.id, { onDelete: 'cascade' }),
    x: doublePrecision('x').notNull(),
    y: doublePrecision('y').notNull(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.characterId] })],
);

// ---------- Custom roll tables (docs/rules/tables.md)

/** A GM's own roll table: one entry per face of a single die (TABLE-1). */
export const customTable = pgTable(
  'custom_table',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind').notNull().default('other'),
    die: text('die').notNull(),
    entries: jsonb('entries').$type<string[]>().notNull(),
    version: integer('version').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('custom_table_campaign_idx').on(t.campaignId),
    check('custom_table_name_length', sql`char_length(${t.name}) between 1 and 80`),
    check('custom_table_kind', sql`${t.kind} in ('encounter', 'rumour', 'other')`),
    check('custom_table_die', sql`${t.die} in ('d4', 'd6', 'd8', 'd10', 'd12', 'd20')`),
  ],
);

// ---------- Game sessions (docs/rules/sessions.md)

/** A numbered play session: the log entries and game time it covered, and a recap the GM can share. */
export const gameSession = pgTable(
  'game_session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    title: text('title').notNull().default(''),
    startedAt: ts('started_at').notNull(),
    endedAt: ts('ended_at'),
    /** Log ids of the "session started" and "session ended" entries; the recap covers what lies between. */
    startLogId: bigint('start_log_id', { mode: 'number' }).notNull(),
    endLogId: bigint('end_log_id', { mode: 'number' }),
    /** The clock (elapsed Turns) at start and end, for the game time a session covered. */
    startTurns: integer('start_turns').notNull(),
    endTurns: integer('end_turns'),
    recap: text('recap').notNull().default(''),
    shared: boolean('shared').notNull().default(false),
    version: integer('version').notNull().default(0),
  },
  (t) => [
    uniqueIndex('game_session_number_idx').on(t.campaignId, t.number),
    check('game_session_title_length', sql`char_length(${t.title}) <= 120`),
    check('game_session_recap_length', sql`char_length(${t.recap}) <= 20000`),
  ],
);

// ---------- Demo sandbox (ADR 0013)

/** Throwaway demo accounts: purged with the campaigns they created once `expiresAt` has passed. */
export const demoAccount = pgTable(
  'demo_account',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The demo GM's campaign; null for the demo player. */
    campaignId: uuid('campaign_id').references(() => campaign.id, { onDelete: 'set null' }),
    /** Salted SHA-256 of the visitor's IP address, for the per-address limit; null for the demo player. */
    ipHash: text('ip_hash'),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    index('demo_account_expires_idx').on(t.expiresAt),
    index('demo_account_ip_idx').on(t.ipHash, t.createdAt),
  ],
);

// ---------- Factions (docs/rules/factions.md), GM only

export const faction = pgTable(
  'faction',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    notes: text('notes').notNull().default(''),
    /** [{ id, name }] in order. */
    resources: jsonb('resources').$type<{ id: string; name: string }[]>().notNull().default([]),
    /** [{ id, name, marks, progress }] in order; the first goal that is not complete is the current one. */
    goals: jsonb('goals')
      .$type<{ id: string; name: string; marks: number; progress: number }[]>()
      .notNull()
      .default([]),
    version: integer('version').notNull().default(0),
    createdAt: ts('created_at').notNull(),
    updatedAt: ts('updated_at').notNull(),
  },
  (t) => [index('faction_campaign_idx').on(t.campaignId)],
);

// ---------- Presence and command receipts (docs/rebuild/08)

/** Who is at the table: refreshed by a heartbeat; "online" means seen recently. Works across server instances. */
export const presence = pgTable(
  'presence',
  {
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    location: text('location').notNull().default('campaign'),
    lastSeenAt: ts('last_seen_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.userId] })],
);

/**
 * The result of a command sent with an `x-command-id`, so a retry after a lost response replays it instead of
 * running the command twice. Kept for a day.
 */
export const commandReceipt = pgTable(
  'command_receipt',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    path: text('path').notNull(),
    output: jsonb('output'),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [index('command_receipt_created_idx').on(t.createdAt)],
);

// ---------- Notes and handouts (docs/rules/notes.md)

export const NOTE_VISIBILITIES = ['private', 'gm', 'members', 'party'] as const;

/**
 * A note or handout. Readers by visibility: private = author; gm = author + GMs; members = author + listed members
 * + GMs; party = everyone. A note can link to one hex (by coordinates on the campaign map) or one settlement.
 */
export const note = pgTable(
  'note',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaign.id, { onDelete: 'cascade' }),
    authorUserId: text('author_user_id').references(() => user.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    visibility: text('visibility').notNull(),
    hexQ: integer('hex_q'),
    hexR: integer('hex_r'),
    settlementId: uuid('settlement_id').references(() => settlement.id, { onDelete: 'set null' }),
    version: integer('version').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('note_campaign_idx').on(t.campaignId),
    check('note_visibility', sql`${t.visibility} in ('private', 'gm', 'members', 'party')`),
    check('note_title_length', sql`char_length(${t.title}) between 1 and 120`),
    check('note_body_length', sql`char_length(${t.body}) <= 20000`),
    check('note_hex_link', sql`(${t.hexQ} is null) = (${t.hexR} is null)`),
    check('note_single_link', sql`${t.hexQ} is null or ${t.settlementId} is null`),
  ],
);

/** Members a `members` note is shared with (besides its author and the GMs). */
export const noteReader = pgTable(
  'note_reader',
  {
    noteId: uuid('note_id')
      .notNull()
      .references(() => note.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.noteId, t.userId] })],
);

export const schema = {
  ...authSchema,
  campaign,
  campaignMember,
  campaignInvite,
  campaignLog,
  character,
  bankAccount,
  pipEntry,
  hexMap,
  hex,
  settlement,
  note,
  noteReader,
  asset,
  blobTombstone,
  mapObject,
  mapToken,
  shownCard,
  adventureSite,
  siteLocation,
  siteToken,
  customTable,
  gameSession,
  presence,
  commandReceipt,
  faction,
  demoAccount,
};
export type Schema = typeof schema;
