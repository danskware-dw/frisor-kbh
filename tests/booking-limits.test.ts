import assert from "node:assert/strict";
import { test } from "node:test";
import { createRateLimiter } from "../src/lib/booking/rate-limit";
import { createBookingSchema } from "../src/lib/booking/validation";
import { calendarStartDate, getPagination } from "../src/lib/admin/booking-lists";

const booking = {
  treatmentId: "klip",
  employeeId: "ahmad",
  date: "2026-12-23",
  time: "12:00",
  customerName: "Kunde",
  customerPhone: "12 34 56 78",
  customerEmail: "kunde@example.invalid",
};

test("a visitor is stopped after the limit and allowed again after the window", () => {
  const allow = createRateLimiter({ limit: 2, windowMs: 1000 });
  assert.equal(allow("a", 0), true);
  assert.equal(allow("a", 10), true);
  assert.equal(allow("a", 20), false);
  assert.equal(allow("b", 20), true);
  assert.equal(allow("a", 1000), true);
});

test("the limiter forgets the oldest visitor instead of growing forever", () => {
  const allow = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });
  allow("a", 0);
  allow("b", 1);
  allow("c", 2);
  assert.equal(allow("c", 3), false);
  assert.equal(allow("a", 4), true);
});

test("a normal booking is accepted and very long fields are rejected in Danish", () => {
  assert.equal(createBookingSchema.safeParse(booking).success, true);
  assert.equal(createBookingSchema.safeParse({ ...booking, notes: "x".repeat(1000) }).success, true);
  const tooLong = {
    customerName: "x".repeat(101),
    customerPhone: "1".repeat(31),
    customerEmail: `${"x".repeat(250)}@example.invalid`,
    notes: "x".repeat(1001),
  };
  for (const [field, value] of Object.entries(tooLong)) {
    const result = createBookingSchema.safeParse({ ...booking, [field]: value });
    assert.equal(result.success, false, field);
    assert.match(result.error!.issues[0].message, /for lang|højst være/);
  }
});

test("a name of only spaces is rejected", () => {
  assert.equal(createBookingSchema.safeParse({ ...booking, customerName: "   " }).success, false);
});

test("pages stay inside the range that exists", () => {
  assert.deepEqual(getPagination(undefined, 0), { page: 1, pageCount: 1, offset: 0, from: 0, to: 0 });
  assert.deepEqual(getPagination("2", 120), { page: 2, pageCount: 3, offset: 50, from: 51, to: 100 });
  assert.equal(getPagination("99", 120).page, 3);
  assert.equal(getPagination("99", 120).to, 120);
  for (const bad of ["0", "-1", "abc", "1.5", ["2", "3"]]) assert.equal(getPagination(bad, 120).page, 1);
  assert.equal(getPagination(undefined, 50).pageCount, 1);
});

test("the calendar starts on a Monday about 90 days back", () => {
  for (const today of ["2026-12-22", "2026-12-26", "2026-12-27", "2027-01-01"]) {
    const start = calendarStartDate(today);
    assert.equal(new Date(`${start}T12:00:00Z`).getUTCDay(), 1);
    const days = (Date.parse(today) - Date.parse(start)) / 86_400_000;
    assert.ok(days >= 90 && days <= 96);
  }
});
