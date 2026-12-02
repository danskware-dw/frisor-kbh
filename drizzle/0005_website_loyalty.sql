CREATE TABLE "loyalty_access_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"ip_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "loyalty_access_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "loyalty_access_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "loyalty_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" text,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"credential_version" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loyalty_members_email_unique" UNIQUE("email"),
	CONSTRAINT "loyalty_email_normalized" CHECK ("loyalty_members"."email" = lower(trim("loyalty_members"."email")))
);
--> statement-breakpoint
ALTER TABLE "loyalty_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "loyalty_requests" (
	"intent_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"visit_id" uuid,
	CONSTRAINT "loyalty_request_kind" CHECK ("loyalty_requests"."kind" IN ('stamp','reward')),
	CONSTRAINT "loyalty_request_status" CHECK ("loyalty_requests"."status" IN ('pending','approved','rejected','expired'))
);
--> statement-breakpoint
ALTER TABLE "loyalty_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "loyalty_visit_bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" text NOT NULL,
	"visit_id" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"released_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "loyalty_visit_bookings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "loyalty_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"paid_confirmed" boolean NOT NULL,
	"reward_treatment_id" text,
	"happened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" text,
	CONSTRAINT "loyalty_visits_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "loyalty_visit_kind" CHECK ("loyalty_visits"."kind" IN ('paid','reward')),
	CONSTRAINT "loyalty_visit_payment" CHECK (("loyalty_visits"."kind"='paid' AND "loyalty_visits"."paid_confirmed"=true AND "loyalty_visits"."reward_treatment_id" IS NULL) OR ("loyalty_visits"."kind"='reward' AND "loyalty_visits"."paid_confirmed"=false AND "loyalty_visits"."reward_treatment_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "loyalty_visits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "loyalty_members" ADD CONSTRAINT "loyalty_members_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_requests" ADD CONSTRAINT "loyalty_requests_member_id_loyalty_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."loyalty_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_requests" ADD CONSTRAINT "loyalty_requests_resolved_by_admin_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_requests" ADD CONSTRAINT "loyalty_requests_visit_id_loyalty_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."loyalty_visits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_visit_bookings" ADD CONSTRAINT "loyalty_visit_bookings_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_visit_bookings" ADD CONSTRAINT "loyalty_visit_bookings_visit_id_loyalty_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."loyalty_visits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_visits" ADD CONSTRAINT "loyalty_visits_member_id_loyalty_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."loyalty_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_visits" ADD CONSTRAINT "loyalty_visits_reward_treatment_id_treatments_id_fk" FOREIGN KEY ("reward_treatment_id") REFERENCES "public"."treatments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_visits" ADD CONSTRAINT "loyalty_visits_actor_id_admin_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_visits" ADD CONSTRAINT "loyalty_visits_voided_by_admin_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "loyalty_access_email_idx" ON "loyalty_access_tokens" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "loyalty_access_ip_idx" ON "loyalty_access_tokens" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "loyalty_requests_member_idx" ON "loyalty_requests" USING btree ("member_id","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "loyalty_request_intent_idx" ON "loyalty_requests" USING btree ("member_id","intent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "loyalty_one_pending_request" ON "loyalty_requests" USING btree ("member_id") WHERE "loyalty_requests"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "loyalty_active_booking" ON "loyalty_visit_bookings" USING btree ("booking_id") WHERE "loyalty_visit_bookings"."released_at" IS NULL;--> statement-breakpoint
CREATE INDEX "loyalty_visits_member_idx" ON "loyalty_visits" USING btree ("member_id");--> statement-breakpoint
REVOKE ALL ON "loyalty_members", "loyalty_visits", "loyalty_requests", "loyalty_visit_bookings", "loyalty_access_tokens" FROM anon, authenticated;
