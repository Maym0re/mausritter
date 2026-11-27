import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const generatorsProcedures = {
  roll: authed.generators.roll.handler(({ context, input, errors }) =>
    run(errors, () => service.rollGenerator(asAuthed(context), input)),
  ),
};
