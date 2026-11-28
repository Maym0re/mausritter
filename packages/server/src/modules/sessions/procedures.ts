import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const sessionsProcedures = {
  list: authed.sessions.list.handler(({ context, input, errors }) =>
    run(errors, () => service.listSessions(asAuthed(context), input)),
  ),
  start: authed.sessions.start.handler(({ context, input, errors }) =>
    run(errors, () => service.startSession(asAuthed(context), input)),
  ),
  end: authed.sessions.end.handler(({ context, input, errors }) =>
    run(errors, () => service.endSession(asAuthed(context), input)),
  ),
  update: authed.sessions.update.handler(({ context, input, errors }) =>
    run(errors, () => service.updateSession(asAuthed(context), input)),
  ),
  regenerateRecap: authed.sessions.regenerateRecap.handler(({ context, input, errors }) =>
    run(errors, () => service.regenerateRecap(asAuthed(context), input)),
  ),
};
