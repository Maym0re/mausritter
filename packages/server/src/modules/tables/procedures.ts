import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const tablesProcedures = {
  list: authed.tables.list.handler(({ context, input, errors }) =>
    run(errors, () => service.listTables(asAuthed(context), input)),
  ),
  create: authed.tables.create.handler(({ context, input, errors }) =>
    run(errors, () => service.createTable(asAuthed(context), input)),
  ),
  update: authed.tables.update.handler(({ context, input, errors }) =>
    run(errors, () => service.updateTable(asAuthed(context), input)),
  ),
  delete: authed.tables.delete.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteTable(asAuthed(context), input)),
  ),
  roll: authed.tables.roll.handler(({ context, input, errors }) =>
    run(errors, () => service.rollTable(asAuthed(context), input)),
  ),
};
