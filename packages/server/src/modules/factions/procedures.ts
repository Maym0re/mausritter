import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const factionsProcedures = {
  list: authed.factions.list.handler(({ context, input, errors }) =>
    run(errors, () => service.listFactions(asAuthed(context), input)),
  ),
  create: authed.factions.create.handler(({ context, input, errors }) =>
    run(errors, () => service.createFaction(asAuthed(context), input)),
  ),
  update: authed.factions.update.handler(({ context, input, errors }) =>
    run(errors, () => service.updateFaction(asAuthed(context), input)),
  ),
  delete: authed.factions.delete.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteFaction(asAuthed(context), input)),
  ),
  advance: authed.factions.advance.handler(({ context, input, errors }) =>
    run(errors, () => service.advanceFaction(asAuthed(context), input)),
  ),
  interfere: authed.factions.interfere.handler(({ context, input, errors }) =>
    run(errors, () => service.interfere(asAuthed(context), input)),
  ),
};
