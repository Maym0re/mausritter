import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';
import * as location from './location';

export const sitesProcedures = {
  locations: authed.sites.locations.handler(({ context, input, errors }) =>
    run(errors, () => location.listLocations(asAuthed(context), input)),
  ),
  location: authed.sites.location.handler(({ context, input, errors }) =>
    run(errors, () => location.getLocation(asAuthed(context), input)),
  ),
  setLocationImage: authed.sites.setLocationImage.handler(({ context, input, errors }) =>
    run(errors, () => location.setLocationImage(asAuthed(context), input)),
  ),
  removeLocation: authed.sites.removeLocation.handler(({ context, input, errors }) =>
    run(errors, () => location.removeLocation(asAuthed(context), input)),
  ),
  updateLocation: authed.sites.updateLocation.handler(({ context, input, errors }) =>
    run(errors, () => location.updateLocation(asAuthed(context), input)),
  ),
  setFog: authed.sites.setFog.handler(({ context, input, errors }) =>
    run(errors, () => location.setFog(asAuthed(context), input)),
  ),
  moveLocationToken: authed.sites.moveLocationToken.handler(({ context, input, errors }) =>
    run(errors, () => location.moveLocationToken(asAuthed(context), input)),
  ),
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
