import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const playProcedures = {
  state: authed.play.state.handler(({ context, input, errors }) =>
    run(errors, () => service.getState(asAuthed(context), input.campaignId)),
  ),
  advance: authed.play.advance.handler(({ context, input, errors }) =>
    run(errors, () => service.advance(asAuthed(context), input)),
  ),
  setMode: authed.play.setMode.handler(({ context, input, errors }) =>
    run(errors, () => service.setMode(asAuthed(context), input)),
  ),
  setSeason: authed.play.setSeason.handler(({ context, input, errors }) =>
    run(errors, () => service.setSeason(asAuthed(context), input)),
  ),
  rollWeather: authed.play.rollWeather.handler(({ context, input, errors }) =>
    run(errors, () => service.rollWeather(asAuthed(context), input.campaignId)),
  ),
  roll: authed.play.roll.handler(({ context, input, errors }) =>
    run(errors, () => service.roll(asAuthed(context), input)),
  ),
  rollSave: authed.play.rollSave.handler(({ context, input, errors }) =>
    run(errors, () => service.rollSave(asAuthed(context), input)),
  ),
  rollLuck: authed.play.rollLuck.handler(({ context, input, errors }) =>
    run(errors, () => service.rollLuck(asAuthed(context), input)),
  ),
  rollReaction: authed.play.rollReaction.handler(({ context, input, errors }) =>
    run(errors, () => service.rollReaction(asAuthed(context), input)),
  ),
  rollEncounter: authed.play.rollEncounter.handler(({ context, input, errors }) =>
    run(errors, () => service.rollEncounter(asAuthed(context), input)),
  ),
  log: authed.play.log.handler(({ context, input, errors }) =>
    run(errors, () => service.getLog(asAuthed(context), input)),
  ),
  placeParty: authed.play.placeParty.handler(({ context, input, errors }) =>
    run(errors, () => service.placeParty(asAuthed(context), input)),
  ),
  travel: authed.play.travel.handler(({ context, input, errors }) =>
    run(errors, () => service.travel(asAuthed(context), input)),
  ),
  forage: authed.play.forage.handler(({ context, input, errors }) =>
    run(errors, () => service.forage(asAuthed(context), input)),
  ),
};
