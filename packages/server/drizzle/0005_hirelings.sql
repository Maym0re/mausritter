ALTER TABLE "character" ADD COLUMN "employer_id" uuid;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "hireling_type" text;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "wage" integer;--> statement-breakpoint
ALTER TABLE "character" ADD CONSTRAINT "character_employer_id_character_id_fk" FOREIGN KEY ("employer_id") REFERENCES "public"."character"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "character_employer_idx" ON "character" USING btree ("employer_id");--> statement-breakpoint
ALTER TABLE "character" ADD CONSTRAINT "character_hireling_fields" CHECK ("character"."kind" <> 'hireling' or ("character"."hireling_type" is not null and "character"."wage" is not null and "character"."wage" >= 0));