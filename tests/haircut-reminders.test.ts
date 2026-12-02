import assert from "node:assert/strict";
import { test } from "node:test";
import { GET as showUnsubscribe, POST as unsubscribe } from "../src/app/afmeld-klipning/route";
import { createBookingSchema } from "../src/lib/booking/validation";
import { GET as runCron } from "../src/app/api/cron/haircut-reminders/route";

const booking = {
  treatmentId: "herreklip", employeeId: "ahmad", date: "2099-10-23", time: "10:00",
  customerName: "Kunde", customerPhone: "12345678", customerEmail: "kunde@example.invalid",
};

test("old clients can book without consent and only real booleans are accepted", () => {
  assert.equal(createBookingSchema.parse(booking).haircutReminder, undefined);
  assert.equal(createBookingSchema.parse({ ...booking, haircutReminder: false }).haircutReminder, false);
  assert.equal(createBookingSchema.parse({ ...booking, haircutReminder: true }).haircutReminder, true);
  assert.equal(createBookingSchema.safeParse({ ...booking, haircutReminder: "false" }).success, false);
});

test("email link previews show a confirmation form without revoking consent", async () => {
  const request = new Request("https://example.invalid/afmeld-klipning?token=00000000-0000-4000-8000-000000000001");
  const response = showUnsubscribe(request);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /form method="post"/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
});

test("invalid unsubscribe links and unauthorized cron runs are rejected before database access", async () => {
  const request = new Request("https://example.invalid/");
  assert.equal((await unsubscribe(request)).status, 400);
  assert.equal((await runCron(request)).status, 401);
});
