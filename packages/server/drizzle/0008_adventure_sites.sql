CREATE TABLE "adventure_site" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"seed" text NOT NULL,
	"hex_q" integer,
	"hex_r" integer,
	"document" jsonb NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adventure_site_name_length" CHECK (char_length("adventure_site"."name") between 1 and 80),
	CONSTRAINT "adventure_site_hex" CHECK (("adventure_site"."hex_q" is null) = ("adventure_site"."hex_r" is null))
);
--> statement-breakpoint
ALTER TABLE "adventure_site" ADD CONSTRAINT "adventure_site_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adventure_site_campaign_idx" ON "adventure_site" USING btree ("campaign_id");