import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getMinutesInTimeZone,
  isPastBookingTime,
} from "../src/lib/booking/business-hours";

// 13:05 UTC is 14:05 in Copenhagen in winter (CET) and 15:05 in summer (CEST).
const winter = new Date("2026-12-22T13:05:00Z");
const summer = new Date("2026-07-14T13:05:00Z");

test("reads the clock in Copenhagen time, including summer time", () => {
  assert.equal(getMinutesInTimeZone(winter), 14 * 60 + 5);
  assert.equal(getMinutesInTimeZone(summer), 15 * 60 + 5);
});

test("times that already started today are past", () => {
  assert.equal(isPastBookingTime("2026-12-22", "10:00", winter), true);
  assert.equal(isPastBookingTime("2026-12-22", "14:00", winter), true);
  assert.equal(isPastBookingTime("2026-12-22", "14:20", winter), false);
  assert.equal(isPastBookingTime("2026-07-14", "15:00", summer), true);
  assert.equal(isPastBookingTime("2026-07-14", "15:20", summer), false);
});

test("a time starting this exact minute can no longer be booked", () => {
  const atTwo = new Date("2026-12-22T13:00:30Z"); // 14:00:30 Copenhagen
  assert.equal(isPastBookingTime("2026-12-22", "14:00", atTwo), true);
});

test("other days are judged by date only", () => {
  assert.equal(isPastBookingTime("2026-12-23", "10:00", winter), false);
  assert.equal(isPastBookingTime("2026-12-21", "17:40", winter), true);
});

test("the date flips at Copenhagen midnight, not UTC midnight", () => {
  const justAfterMidnight = new Date("2026-12-22T23:30:00Z"); // 00:30 on 23 Dec
  assert.equal(isPastBookingTime("2026-12-22", "17:40", justAfterMidnight), true);
  assert.equal(isPastBookingTime("2026-12-23", "10:00", justAfterMidnight), false);
});

test("a notice period hides times starting too soon", () => {
  assert.equal(isPastBookingTime("2026-12-22", "16:00", winter, 120), true);
  assert.equal(isPastBookingTime("2026-12-22", "16:20", winter, 120), false);
});
