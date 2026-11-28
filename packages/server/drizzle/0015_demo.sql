CREATE TABLE "demo_account" (
	"user_id" text PRIMARY KEY NOT NULL,
	"campaign_id" uuid,
	"ip_hash" text,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "demo_account" ADD CONSTRAINT "demo_account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_account" ADD CONSTRAINT "demo_account_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaign"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_account_expires_idx" ON "demo_account" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "demo_account_ip_idx" ON "demo_account" USING btree ("ip_hash","created_at");