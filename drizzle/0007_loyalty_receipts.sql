ALTER TABLE "loyalty_visits" ADD COLUMN "receipt_payload" jsonb;--> statement-breakpoint
ALTER TABLE "loyalty_visits" ADD COLUMN "receipt_prepared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "loyalty_visits" ADD COLUMN "receipt_sent_at" timestamp with time zone;