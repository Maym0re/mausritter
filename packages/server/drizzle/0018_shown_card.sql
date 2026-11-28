CREATE TABLE "shown_card" (
	"campaign_id" uuid PRIMARY KEY NOT NULL,
	"id" uuid NOT NULL,
	"content" jsonb NOT NULL,
	"caption" text,
	"asset_id" uuid,
	"shown_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shown_card" ADD CONSTRAINT "shown_card_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shown_card" ADD CONSTRAINT "shown_card_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;