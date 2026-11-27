ALTER TABLE "campaign" ADD COLUMN "party_q" integer;--> statement-breakpoint
ALTER TABLE "campaign" ADD COLUMN "party_r" integer;--> statement-breakpoint
ALTER TABLE "hex" ADD COLUMN "difficult" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign" ADD CONSTRAINT "campaign_party_hex" CHECK (("campaign"."party_q" is null) = ("campaign"."party_r" is null));