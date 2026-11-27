CREATE TABLE "custom_table" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"die" text NOT NULL,
	"entries" jsonb NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "custom_table_name_length" CHECK (char_length("custom_table"."name") between 1 and 80),
	CONSTRAINT "custom_table_kind" CHECK ("custom_table"."kind" in ('encounter', 'rumour', 'other')),
	CONSTRAINT "custom_table_die" CHECK ("custom_table"."die" in ('d4', 'd6', 'd8', 'd10', 'd12', 'd20'))
);
--> statement-breakpoint
ALTER TABLE "custom_table" ADD CONSTRAINT "custom_table_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "custom_table_campaign_idx" ON "custom_table" USING btree ("campaign_id");