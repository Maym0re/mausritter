CREATE TABLE "note" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"author_user_id" text,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"visibility" text NOT NULL,
	"hex_q" integer,
	"hex_r" integer,
	"settlement_id" uuid,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "note_visibility" CHECK ("note"."visibility" in ('private', 'gm', 'members', 'party')),
	CONSTRAINT "note_title_length" CHECK (char_length("note"."title") between 1 and 120),
	CONSTRAINT "note_body_length" CHECK (char_length("note"."body") <= 20000),
	CONSTRAINT "note_hex_link" CHECK (("note"."hex_q" is null) = ("note"."hex_r" is null)),
	CONSTRAINT "note_single_link" CHECK ("note"."hex_q" is null or "note"."settlement_id" is null)
);
--> statement-breakpoint
CREATE TABLE "note_reader" (
	"note_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "note_reader_note_id_user_id_pk" PRIMARY KEY("note_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_settlement_id_settlement_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."settlement"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_reader" ADD CONSTRAINT "note_reader_note_id_note_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."note"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_reader" ADD CONSTRAINT "note_reader_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "note_campaign_idx" ON "note" USING btree ("campaign_id");