import { after, before, beforeEach } from "node:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import pg from "pg";
import { getDb } from "../../src/lib/db/client";

export function loyaltyFixture() {
  config({ path: ".env.local", quiet: true });
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url)
    throw new Error("A database URL is required for isolated loyalty tests.");
  if (
    new URL(url).hostname.endsWith(".pooler.supabase.com") &&
    new URL(url).port !== "5432"
  )
    throw new Error(
      "Tests require a session-mode database connection (port 5432), never a transaction pooler.",
    );
  const schema = `loyalty_test_${process.pid}_${Date.now()}`;
  const client = new pg.Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
  });
  const testUrl = new URL(url);
  testUrl.searchParams.set("options", `-c search_path=${schema}`);
  process.env.DATABASE_URL = testUrl.toString();
  process.env.LOYALTY_ENABLED = "true";
  process.env.LOYALTY_SESSION_SECRET =
    "test-secret-with-more-than-thirty-two-characters";
  process.env.LOYALTY_REWARD_TREATMENT_ID = "test-cut";
  const adminId = randomUUID();
  const memberId = randomUUID();
  before(async () => {
    await client.connect();
    await client.query(`CREATE SCHEMA "${schema}"`);
    for (const table of [
      "categories",
      "treatments",
      "employees",
      "customers",
      "bookings",
      "admin_users",
    ]) {
      await client.query(
        `CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING ALL)`,
      );
    }
    await client.query(`SET search_path TO "${schema}"`);
    for (const file of [
      "drizzle/0005_website_loyalty.sql",
      "drizzle/0006_loyalty_card_links.sql",
      "drizzle/0007_loyalty_receipts.sql",
    ]) {
      const migration = readFileSync(file, "utf8").replaceAll(
        '"public".',
        `"${schema}".`,
      );
      await client.query(migration);
    }
  });
  beforeEach(async () => {
    await client.query(
      `TRUNCATE ${["loyalty_requests", "loyalty_visit_bookings", "loyalty_visits", "loyalty_members", "loyalty_access_tokens", "bookings", "customers", "admin_users", "treatments", "employees", "categories"].map((name) => `"${schema}"."${name}"`).join(",")} CASCADE`,
    );
    await client.query(
      "INSERT INTO admin_users (id,auth_user_id,email,full_name,role) VALUES ($1,$2,'admin@example.invalid','Test admin','admin')",
      [adminId, randomUUID()],
    );
    await client.query(
      "INSERT INTO customers (id,name,email,phone) VALUES ('customer','Ali','ali@example.invalid','12345678')",
    );
    await client.query(
      "INSERT INTO loyalty_members (id,customer_id,name,email,phone) VALUES ($1,'customer','Ali','ali@example.invalid','12345678')",
      [memberId],
    );
    await client.query(
      "INSERT INTO categories (id,name) VALUES ('klip','Klip')",
    );
    await client.query(
      "INSERT INTO treatments (id,category_id,name,duration_minutes,price) VALUES ('test-cut','klip','Herreklip',30,'200 kr')",
    );
    await client.query(
      "INSERT INTO employees (id,name) VALUES ('barber','Ahmad')",
    );
  });
  after(async () => {
    await getDb().$client.end();
    await client.query("RESET search_path").catch(() => {});
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
  });
  return {
    client,
    schema,
    adminId,
    memberId,
    booking: async (id: string, customerId = "customer") => {
      await client.query(
        "INSERT INTO bookings (id,treatment_id,treatment_name,employee_id,employee_name,customer_id,date,time,duration_minutes) VALUES ($1,'test-cut','Herreklip','barber','Ahmad',$2,'2020-01-01','10:00',30)",
        [id, customerId],
      );
    },
  };
}
