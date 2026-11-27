CREATE TABLE "asset" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"uploader_user_id" text,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"sha256" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_content_type" CHECK ("asset"."content_type" in ('image/png', 'image/jpeg', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "map_object" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"map_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"visibility" text DEFAULT 'gm' NOT NULL,
	"icon" text,
	"label" text,
	"asset_id" uuid,
	"width" double precision,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map_object_kind" CHECK ("map_object"."kind" in ('marker', 'image')),
	CONSTRAINT "map_object_visibility" CHECK ("map_object"."visibility" in ('all', 'gm')),
	CONSTRAINT "map_object_shape" CHECK (("map_object"."kind" = 'marker' and "map_object"."icon" is not null and "map_object"."asset_id" is null) or ("map_object"."kind" = 'image' and "map_object"."asset_id" is not null and "map_object"."width" is not null))
);
--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_uploader_user_id_user_id_fk" FOREIGN KEY ("uploader_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_object" ADD CONSTRAINT "map_object_map_id_hex_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."hex_map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_object" ADD CONSTRAINT "map_object_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_campaign_idx" ON "asset" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "map_object_map_idx" ON "map_object" USING btree ("map_id");