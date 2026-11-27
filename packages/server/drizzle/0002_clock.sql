ALTER TABLE "campaign" ADD COLUMN "elapsed_turns" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign" ADD COLUMN "clock_mode" text DEFAULT 'site' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign" ADD COLUMN "weather_day" integer;--> statement-breakpoint
ALTER TABLE "campaign" ADD COLUMN "weather_text" text;--> statement-breakpoint
ALTER TABLE "campaign" ADD COLUMN "weather_poor" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign" ADD CONSTRAINT "campaign_clock" CHECK ("campaign"."elapsed_turns" >= 0 and "campaign"."clock_mode" in ('site', 'wilderness'));