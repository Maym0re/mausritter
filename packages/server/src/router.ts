import { eq } from 'drizzle-orm';
import { demoAccount, user } from './db/schema';
import { authed, pub } from './orpc';
import { campaignProcedures, inviteProcedures } from './modules/campaigns/procedures';
import { characterProcedures } from './modules/characters/procedures';
import { playProcedures } from './modules/play/procedures';
import { mapProcedures } from './modules/map/procedures';
import { notesProcedures } from './modules/notes/procedures';
import { sitesProcedures } from './modules/sites/procedures';
import { tablesProcedures } from './modules/tables/procedures';
import { generatorsProcedures } from './modules/generators/procedures';
import { sessionsProcedures } from './modules/sessions/procedures';
import { presenceProcedures } from './modules/presence/procedures';
import { factionsProcedures } from './modules/factions/procedures';
import { cardsProcedures } from './modules/cards/procedures';
import { purseProcedures } from './modules/purse/procedures';

const meProcedures = {
  get: authed.me.get.handler(async ({ context, errors }) => {
    const rows = await context.db
      .select({ name: user.name, demoExpiresAt: demoAccount.expiresAt })
      .from(user)
      .leftJoin(demoAccount, eq(demoAccount.userId, user.id))
      .where(eq(user.id, context.userId))
      .limit(1);
    if (!rows[0]) throw errors.UNAUTHORIZED();
    return {
      userId: context.userId,
      displayName: rows[0].name,
      demoExpiresAt: rows[0].demoExpiresAt?.toISOString() ?? null,
    };
  }),
};

export const router = pub.router({
  me: meProcedures,
  campaign: campaignProcedures,
  invite: inviteProcedures,
  character: characterProcedures,
  play: playProcedures,
  map: mapProcedures,
  notes: notesProcedures,
  sites: sitesProcedures,
  tables: tablesProcedures,
  generators: generatorsProcedures,
  sessions: sessionsProcedures,
  presence: presenceProcedures,
  factions: factionsProcedures,
  cards: cardsProcedures,
  purse: purseProcedures,
});

export type Router = typeof router;
