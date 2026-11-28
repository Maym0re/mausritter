CREATE TABLE "game_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"start_log_id" bigint NOT NULL,
	"end_log_id" bigint,
	"start_turns" integer NOT NULL,
	"end_turns" integer,
	"recap" text DEFAULT '' NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "game_session_title_length" CHECK (char_length("game_session"."title") <= 120),
	CONSTRAINT "game_session_recap_length" CHECK (char_length("game_session"."recap") <= 20000)
);
--> statement-breakpoint
ALTER TABLE "game_session" ADD CONSTRAINT "game_session_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "game_session_number_idx" ON "game_session" USING btree ("campaign_id","number");