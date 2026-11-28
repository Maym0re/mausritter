import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const mapProcedures = {
  get: authed.map.get.handler(({ context, input, errors }) =>
    run(errors, () => service.getMap(asAuthed(context), input.campaignId)),
  ),
  generate: authed.map.generate.handler(({ context, input, errors }) =>
    run(errors, () => service.generateMap(asAuthed(context), input)),
  ),
  addHex: authed.map.addHex.handler(({ context, input, errors }) =>
    run(errors, () => service.addHex(asAuthed(context), input)),
  ),
  updateHex: authed.map.updateHex.handler(({ context, input, errors }) =>
    run(errors, () => service.updateHex(asAuthed(context), input)),
  ),
  rerollHex: authed.map.rerollHex.handler(({ context, input, errors }) =>
    run(errors, () => service.rerollHex(asAuthed(context), input)),
  ),
  setRevealed: authed.map.setRevealed.handler(({ context, input, errors }) =>
    run(errors, () => service.setRevealed(asAuthed(context), input)),
  ),
  deleteHex: authed.map.deleteHex.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteHex(asAuthed(context), input)),
  ),
  playerNotes: authed.map.playerNotes.handler(({ context, input, errors }) =>
    run(errors, () => service.playerNotes(asAuthed(context), input)),
  ),
  generateSettlement: authed.map.generateSettlement.handler(({ context, input, errors }) =>
    run(errors, () => service.generateSettlementOnHex(asAuthed(context), input)),
  ),
  removeSettlement: authed.map.removeSettlement.handler(({ context, input, errors }) =>
    run(errors, () => service.removeSettlement(asAuthed(context), input)),
  ),
  updateSettlement: authed.map.updateSettlement.handler(({ context, input, errors }) =>
    run(errors, () => service.updateSettlement(asAuthed(context), input)),
  ),
  addMarker: authed.map.addMarker.handler(({ context, input, errors }) =>
    run(errors, () => service.addMarker(asAuthed(context), input)),
  ),
  addImage: authed.map.addImage.handler(({ context, input, errors }) =>
    run(errors, () => service.addImage(asAuthed(context), input)),
  ),
  updateObject: authed.map.updateObject.handler(({ context, input, errors }) =>
    run(errors, () => service.updateObject(asAuthed(context), input)),
  ),
  deleteObject: authed.map.deleteObject.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteObject(asAuthed(context), input)),
  ),
  moveToken: authed.map.moveToken.handler(({ context, input, errors }) =>
    run(errors, () => service.moveToken(asAuthed(context), input)),
  ),
  ping: authed.map.ping.handler(({ context, input, errors }) =>
    run(errors, () => service.ping(asAuthed(context), input)),
  ),
  exportMap: authed.map.exportMap.handler(({ context, input, errors }) =>
    run(errors, () => service.exportMap(asAuthed(context), input.campaignId)),
  ),
  importMap: authed.map.importMap.handler(({ context, input, errors }) =>
    run(errors, () => service.importMap(asAuthed(context), input)),
  ),
};
