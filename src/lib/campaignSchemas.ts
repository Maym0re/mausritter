import { z } from 'zod';

// Fields a GM may change through PATCH /api/campaigns/[id].
// strictObject rejects every other key (gmId, players, characters, nested Prisma writes, ...).
export const CampaignUpdateSchema = z
	.strictObject({
		name: z.string().trim().min(1).max(200).optional(),
		description: z.string().max(5000).nullable().optional(),
	})
	.refine(data => data.name !== undefined || data.description !== undefined, {
		message: 'Nothing to update',
	});

export type CampaignUpdate = z.infer<typeof CampaignUpdateSchema>;
