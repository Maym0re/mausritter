import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const cardsProcedures = {
  shown: authed.cards.shown.handler(({ context, input, errors }) =>
    run(errors, () => service.getShown(asAuthed(context), input)),
  ),
  show: authed.cards.show.handler(({ context, input, errors }) =>
    run(errors, () => service.showCard(asAuthed(context), input)),
  ),
  hide: authed.cards.hide.handler(({ context, input, errors }) =>
    run(errors, () => service.hideCard(asAuthed(context), input)),
  ),
};
