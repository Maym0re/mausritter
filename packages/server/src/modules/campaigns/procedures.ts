import { asAuthed, authed, run } from '../../orpc';
import * as service from './service';

// Thin handlers: validate (done by the contract), call the service, map errors.

export const campaignProcedures = {
  list: authed.campaign.list.handler(({ context, errors }) =>
    run(errors, () => service.listCampaigns(asAuthed(context))),
  ),
  create: authed.campaign.create.handler(({ context, input, errors }) =>
    run(errors, () => service.createCampaign(asAuthed(context), input)),
  ),
  get: authed.campaign.get.handler(({ context, input, errors }) =>
    run(errors, () => service.getCampaign(asAuthed(context), input.campaignId)),
  ),
  update: authed.campaign.update.handler(({ context, input, errors }) =>
    run(errors, () => service.updateCampaign(asAuthed(context), input)),
  ),
  delete: authed.campaign.delete.handler(({ context, input, errors }) =>
    run(errors, () => service.deleteCampaign(asAuthed(context), input.campaignId)),
  ),
  members: authed.campaign.members.handler(({ context, input, errors }) =>
    run(errors, () => service.listMembers(asAuthed(context), input.campaignId)),
  ),
  removeMember: authed.campaign.removeMember.handler(({ context, input, errors }) =>
    run(errors, () => service.removeMember(asAuthed(context), input)),
  ),
  leave: authed.campaign.leave.handler(({ context, input, errors }) =>
    run(errors, () => service.leaveCampaign(asAuthed(context), input.campaignId)),
  ),
};

export const inviteProcedures = {
  create: authed.invite.create.handler(({ context, input, errors }) =>
    run(errors, () => service.createInvite(asAuthed(context), input)),
  ),
  list: authed.invite.list.handler(({ context, input, errors }) =>
    run(errors, () => service.listInvites(asAuthed(context), input.campaignId)),
  ),
  revoke: authed.invite.revoke.handler(({ context, input, errors }) =>
    run(errors, () => service.revokeInvite(asAuthed(context), input)),
  ),
  preview: authed.invite.preview.handler(({ context, input, errors }) =>
    run(errors, () => service.previewInvite(asAuthed(context), input.token)),
  ),
  accept: authed.invite.accept.handler(({ context, input, errors }) =>
    run(errors, () => service.acceptInvite(asAuthed(context), input.token)),
  ),
};
