import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

export const purseProcedures = {
  get: authed.purse.get.handler(({ context, input, errors }) =>
    run(errors, () => service.getPurse(asAuthed(context), input)),
  ),
  earnSpend: authed.purse.earnSpend.handler(({ context, input, errors }) =>
    run(errors, () => service.earnSpend(asAuthed(context), input)),
  ),
  give: authed.purse.give.handler(({ context, input, errors }) =>
    run(errors, () => service.give(asAuthed(context), input)),
  ),
  selfless: authed.purse.selfless.handler(({ context, input, errors }) =>
    run(errors, () => service.selfless(asAuthed(context), input)),
  ),
  deposit: authed.purse.deposit.handler(({ context, input, errors }) =>
    run(errors, () => service.deposit(asAuthed(context), input)),
  ),
  withdraw: authed.purse.withdraw.handler(({ context, input, errors }) =>
    run(errors, () => service.withdraw(asAuthed(context), input)),
  ),
};
