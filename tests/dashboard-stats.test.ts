import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  buildDashboardStats,
  parsePriceLabel,
  type DashboardBooking,
} from "../src/lib/admin/dashboard-stats";

const today = "2026-12-22"; // a Tuesday
let nextId = 0;
const booking = (overrides: Partial<DashboardBooking>): DashboardBooking => ({
  id: `bk_${nextId++}`,
  date: today,
  time: "10:00",
  status: "confirmed",
  treatmentName: "Herreklip",
  employeeName: "Ahmad",
  priceLabel: "200 kr.",
  customerName: "Test",
  ...overrides,
});

test("reads Danish price labels", () => {
  assert.equal(parsePriceLabel("200 kr."), 200);
  assert.equal(parsePriceLabel("fra 1.200,50 kr"), 1200.5);
  assert.equal(parsePriceLabel("Gratis"), 0);
  assert.equal(parsePriceLabel(null), 0);
});

test("adds days across month, year and summer-time changes", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-28", 2), "2026-03-30");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("today's figures leave out cancelled bookings and sort by time", () => {
  const stats = buildDashboardStats(
    [
      booking({ time: "14:00", priceLabel: "300 kr." }),
      booking({ time: "10:20" }),
      booking({ time: "11:00", status: "cancelled" }),
      booking({ date: "2026-12-21" }),
    ],
    today
  );
  assert.equal(stats.todayCount, 2);
  assert.equal(stats.todayRevenue, 500);
  assert.deepEqual(stats.todaysAppointments.map((row) => row.time), ["10:20", "14:00"]);
});

test("the coming week starts tomorrow and ends seven days from today", () => {
  const stats = buildDashboardStats(
    ["2026-12-22", "2026-12-23", "2026-12-29", "2026-12-30"].map((date) => booking({ date })),
    today
  );
  assert.equal(stats.upcomingWeek, 2);
});

test("the seven-day chart ends today and includes empty days", () => {
  const { lastSevenDays } = buildDashboardStats(
    [booking({}), booking({ date: "2026-12-16" }), booking({ date: "2026-12-15" })],
    today
  );
  assert.equal(lastSevenDays.length, 7);
  assert.equal(lastSevenDays[0].date, "2026-12-16");
  assert.equal(lastSevenDays[6].date, today);
  assert.deepEqual(lastSevenDays.map((day) => day.bookings), [1, 0, 0, 0, 0, 0, 1]);
});

test("popular services group everything after the top four", () => {
  const rows = ["A", "A", "A", "B", "B", "C", "D", "E", "F"].map((treatmentName) =>
    booking({ treatmentName })
  );
  rows.push(booking({ treatmentName: "Old", date: "2026-11-22" }));
  rows.push(booking({ treatmentName: "Future", date: "2026-12-23" }));
  assert.deepEqual(buildDashboardStats(rows, today).servicePopularity, [
    { name: "A", value: 3 },
    { name: "B", value: 2 },
    { name: "C", value: 1 },
    { name: "D", value: 1 },
    { name: "Andet", value: 2 },
  ]);
});
