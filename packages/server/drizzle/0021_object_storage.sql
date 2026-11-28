CREATE TABLE "blob_tombstone" (
	"key" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "asset" ALTER COLUMN "data" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "storage_key" text;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_bytes_somewhere" CHECK ("asset"."data" is not null or "asset"."storage_key" is not null);