CREATE TABLE "haircut_reminders" (
	"booking_id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"consent_text" text NOT NULL,
	"consent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"token" uuid DEFAULT gen_random_uuid() NOT NULL,
	"revoked_at" timestamp with time zone,
	"first_attempt_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	CONSTRAINT "haircut_reminders_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "haircut_reminders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "haircut_reminders" ADD CONSTRAINT "haircut_reminders_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
REVOKE ALL ON TABLE "haircut_reminders" FROM PUBLIC, anon, authenticated;
