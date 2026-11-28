ALTER TABLE "site_location" ADD COLUMN "fog_cells" text;--> statement-breakpoint
ALTER TABLE "site_location" ADD COLUMN "player_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "site_location" ADD CONSTRAINT "site_location_player_asset_id_asset_id_fk" FOREIGN KEY ("player_asset_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;