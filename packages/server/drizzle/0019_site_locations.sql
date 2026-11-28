CREATE TABLE "site_location" (
	"site_id" uuid PRIMARY KEY NOT NULL,
	"asset_id" uuid NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"pins" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_token" (
	"site_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_token_site_id_character_id_pk" PRIMARY KEY("site_id","character_id")
);
--> statement-breakpoint
ALTER TABLE "site_location" ADD CONSTRAINT "site_location_site_id_adventure_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."adventure_site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_location" ADD CONSTRAINT "site_location_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_token" ADD CONSTRAINT "site_token_site_id_adventure_site_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."adventure_site"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_token" ADD CONSTRAINT "site_token_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE cascade ON UPDATE no action;