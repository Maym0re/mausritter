import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const presenceProcedures = {
  heartbeat: authed.presence.heartbeat.handler(({ context, input, errors }) =>
    run(errors, () => service.heartbeat(asAuthed(context), input)),
  ),
  list: authed.presence.list.handler(({ context, input, errors }) =>
    run(errors, () => service.list(asAuthed(context), input)),
  ),
};
