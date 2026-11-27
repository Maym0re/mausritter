CREATE TABLE "hex" (
	"map_id" uuid NOT NULL,
	"q" integer NOT NULL,
	"r" integer NOT NULL,
	"terrain" text NOT NULL,
	"name" text,
	"landmark" text,
	"detail" text,
	"settlement_id" uuid,
	"revealed" boolean DEFAULT false NOT NULL,
	"player_notes" text DEFAULT '' NOT NULL,
	"gm_notes" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hex_map_id_q_r_pk" PRIMARY KEY("map_id","q","r"),
	CONSTRAINT "hex_terrain" CHECK ("hex"."terrain" in ('countryside', 'forest', 'river', 'human-town')),
	CONSTRAINT "hex_coords" CHECK (abs("hex"."q") <= 200 and abs("hex"."r") <= 200)
);
--> statement-breakpoint
CREATE TABLE "hex_map" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"seed" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hex_map_campaign_id_unique" UNIQUE("campaign_id")
);
--> statement-breakpoint
CREATE TABLE "settlement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"size" text NOT NULL,
	"size_label" text NOT NULL,
	"governance" text NOT NULL,
	"inhabitants" text NOT NULL,
	"features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"industries" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"event" text NOT NULL,
	"tavern" jsonb,
	"notes" text DEFAULT '' NOT NULL,
	"gm_notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hex" ADD CONSTRAINT "hex_map_id_hex_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."hex_map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hex" ADD CONSTRAINT "hex_settlement_id_settlement_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."settlement"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hex_map" ADD CONSTRAINT "hex_map_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "settlement_campaign_idx" ON "settlement" USING btree ("campaign_id");