import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const sitesProcedures = {
  list: authed.sites.list.handler(({ context, input, errors }) =>
    run(errors, () => service.listSites(asAuthed(context), input)),
  ),
  get: authed.sites.get.handler(({ context, input, errors }) =>
    run(errors, () => service.getSite(asAuthed(context), input)),
  ),
  generate: authed.sites.generate.handler(({ context, input, errors }) =>
    run(errors, () => service.generateSiteCommand(asAuthed(context), input)),
  ),
  update: authed.sites.update.handler(({ context, input, errors }) =>
    run(errors, () => service.updateSite(asAuthed(context), input)),
  ),
  reroll: authed.sites.reroll.handler(({ context, input, errors }) =>
    run(errors, () => service.rerollSite(asAuthed(context), input)),
  ),
  addRoom: authed.sites.addRoom.handler(({ context, input, errors }) =>
    run(errors, () => service.addRoom(asAuthed(context), input)),
  ),
  removeRoom: authed.sites.removeRoom.handler(({ context, input, errors }) =>
    run(errors, () => service.removeRoom(asAuthed(context), input)),
  ),
  rollEncounter: authed.sites.rollEncounter.handler(({ context, input, errors }) =>
    run(errors, () => service.rollEncounter(asAuthed(context), input)),
  ),
  delete: authed.sites.delete.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteSite(asAuthed(context), input)),
  ),
};
