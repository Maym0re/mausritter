import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const notesProcedures = {
  list: authed.notes.list.handler(({ context, input, errors }) =>
    run(errors, () => service.listNotes(asAuthed(context), input)),
  ),
  create: authed.notes.create.handler(({ context, input, errors }) =>
    run(errors, () => service.createNote(asAuthed(context), input)),
  ),
  update: authed.notes.update.handler(({ context, input, errors }) =>
    run(errors, () => service.updateNote(asAuthed(context), input)),
  ),
  delete: authed.notes.delete.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteNote(asAuthed(context), input)),
  ),
};
