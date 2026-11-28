CREATE TABLE "map_token" (
	"character_id" uuid PRIMARY KEY NOT NULL,
	"map_id" uuid NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "map_token" ADD CONSTRAINT "map_token_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_token" ADD CONSTRAINT "map_token_map_id_hex_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."hex_map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_token_map_idx" ON "map_token" USING btree ("map_id");