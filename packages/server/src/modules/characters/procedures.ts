import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const characterProcedures = {
  list: authed.character.list.handler(({ context, input, errors }) =>
    run(errors, () => service.listCharacters(asAuthed(context), input.campaignId)),
  ),
  get: authed.character.get.handler(({ context, input, errors }) =>
    run(errors, () => service.getCharacter(asAuthed(context), input)),
  ),
  setPortrait: authed.character.setPortrait.handler(({ context, input, errors }) =>
    run(errors, () => service.setPortrait(asAuthed(context), input)),
  ),
  removePortrait: authed.character.removePortrait.handler(({ context, input, errors }) =>
    run(errors, () => service.removePortrait(asAuthed(context), input)),
  ),
  create: authed.character.create.handler(({ context, input, errors }) =>
    run(errors, () => service.createCharacter(asAuthed(context), input)),
  ),
  updateDetails: authed.character.updateDetails.handler(({ context, input, errors }) =>
    run(errors, () => service.updateDetails(asAuthed(context), input)),
  ),
  setStats: authed.character.setStats.handler(({ context, input, errors }) =>
    run(errors, () => service.setStats(asAuthed(context), input)),
  ),
  applyDamage: authed.character.applyDamage.handler(({ context, input, errors }) =>
    run(errors, () => service.applyDamage(asAuthed(context), input)),
  ),
  resolveStrSave: authed.character.resolveStrSave.handler(({ context, input, errors }) =>
    run(errors, () => service.resolveStrSave(asAuthed(context), input)),
  ),
  rest: authed.character.rest.handler(({ context, input, errors }) =>
    run(errors, () => service.rest(asAuthed(context), input)),
  ),
  addEntry: authed.character.addEntry.handler(({ context, input, errors }) =>
    run(errors, () => service.addInventoryEntry(asAuthed(context), input)),
  ),
  moveEntry: authed.character.moveEntry.handler(({ context, input, errors }) =>
    run(errors, () => service.moveInventoryEntry(asAuthed(context), input)),
  ),
  giveEntry: authed.character.giveEntry.handler(({ context, input, errors }) =>
    run(errors, () => service.giveInventoryEntry(asAuthed(context), input)),
  ),
  removeEntry: authed.character.removeEntry.handler(({ context, input, errors }) =>
    run(errors, () => service.removeInventoryEntry(asAuthed(context), input)),
  ),
  markUsage: authed.character.markUsage.handler(({ context, input, errors }) =>
    run(errors, () => service.markInventoryUsage(asAuthed(context), input)),
  ),
  delete: authed.character.delete.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteCharacter(asAuthed(context), input)),
  ),
  castSpell: authed.character.castSpell.handler(({ context, input, errors }) =>
    run(errors, () => service.castSpell(asAuthed(context), input)),
  ),
  resolveMiscast: authed.character.resolveMiscast.handler(({ context, input, errors }) =>
    run(errors, () => service.resolveMiscast(asAuthed(context), input)),
  ),
  rechargeSpell: authed.character.rechargeSpell.handler(({ context, input, errors }) =>
    run(errors, () => service.rechargeSpell(asAuthed(context), input)),
  ),
  addSpell: authed.character.addSpell.handler(({ context, input, errors }) =>
    run(errors, () => service.addSpell(asAuthed(context), input)),
  ),
  recruitHirelings: authed.character.recruitHirelings.handler(({ context, input, errors }) =>
    run(errors, () => service.recruitHirelings(asAuthed(context), input)),
  ),
  payWages: authed.character.payWages.handler(({ context, input, errors }) =>
    run(errors, () => service.payWages(asAuthed(context), input)),
  ),
  giveShare: authed.character.giveShare.handler(({ context, input, errors }) =>
    run(errors, () => service.giveShare(asAuthed(context), input)),
  ),
  createCreature: authed.character.createCreature.handler(({ context, input, errors }) =>
    run(errors, () => service.createCreature(asAuthed(context), input)),
  ),
};
