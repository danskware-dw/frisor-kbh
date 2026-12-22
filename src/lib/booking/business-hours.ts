import { openingHours } from "../../data/site";
import { createTimeSlots, timeToMinutes } from "./time";
import { isValidDateKey, isValidTimeKey } from "./validation";

export const BOOKING_TIME_ZONE = "Europe/Copenhagen";
export const BOOKING_INTERVAL_MINUTES = 20;

/** Opening and closing time in minutes since midnight. */
export type BusinessHours = {
  startMinutes: number;
  endMinutes: number;
};

/** Returns business hours for a given date, or null if closed (e.g. Sunday). */
export function getBusinessHoursForDate(date: string): BusinessHours | null {
  if (!isValidDateKey(date)) return null;

  // openingHours runs Monday–Sunday, while getUTCDay() starts at Sunday.
  const dayOfWeek = new Date(`${date}T12:00:00Z`).getUTCDay();
  const day = openingHours[(dayOfWeek + 6) % 7];
  if (day.isClosed || !day.openTime || !day.closeTime) return null;
  return {
    startMinutes: timeToMinutes(day.openTime),
    endMinutes: timeToMinutes(day.closeTime),
  };
}

/** Get today's date key in Copenhagen timezone. */
export function getDateKeyInTimeZone(
  now = new Date(),
  timeZone = BOOKING_TIME_ZONE
): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

/** Check if a date is in the past relative to Copenhagen time. */
export function isPastBookingDate(date: string, now = new Date()): boolean {
  return isValidDateKey(date) && date < getDateKeyInTimeZone(now);
}

/**
 * How long before a start time it can still be booked online. 0 means a time
 * can be booked until it begins; e.g. 120 would require two hours' notice.
 */
export const BOOKING_MIN_NOTICE_MINUTES = 0;

/** Minutes since midnight right now in Copenhagen time (handles summer time). */
export function getMinutesInTimeZone(
  now = new Date(),
  timeZone = BOOKING_TIME_ZONE
): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );
  return Number(values.hour) * 60 + Number(values.minute);
}

/**
 * True when a start time on a date has already begun (or is inside the notice
 * window) in Copenhagen time, no matter which clock the visitor's device uses.
 */
export function isPastBookingTime(
  date: string,
  time: string,
  now = new Date(),
  noticeMinutes = BOOKING_MIN_NOTICE_MINUTES
): boolean {
  if (!isValidDateKey(date) || !isValidTimeKey(time)) return true;
  const today = getDateKeyInTimeZone(now);
  if (date !== today) return date < today;
  return timeToMinutes(time) <= getMinutesInTimeZone(now) + noticeMinutes;
}

/** Generate all bookable time slots for a date, given a treatment duration. */
export function createBookableSlots(
  date: string,
  durationMinutes: number,
  intervalMinutes = BOOKING_INTERVAL_MINUTES
): string[] {
  const hours = getBusinessHoursForDate(date);
  if (!hours || durationMinutes <= 0 || intervalMinutes <= 0) return [];

  return createTimeSlots(
    hours.startMinutes,
    hours.endMinutes,
    intervalMinutes
  ).filter(
    (slot) => timeToMinutes(slot) + durationMinutes <= hours.endMinutes
  );
}

/** Check if a given start time is a valid bookable slot. */
export function isBookableStartTime(
  date: string,
  time: string,
  durationMinutes: number,
  intervalMinutes = BOOKING_INTERVAL_MINUTES
): boolean {
  if (!isWithinBusinessHours(date, time, durationMinutes)) return false;
  return timeToMinutes(time) % intervalMinutes === 0;
}

/** Check if a booking fits within business hours. */
export function isWithinBusinessHours(
  date: string,
  time: string,
  durationMinutes: number
): boolean {
  if (!isValidDateKey(date) || !isValidTimeKey(time)) return false;
  const hours = getBusinessHoursForDate(date);
  if (!hours || durationMinutes <= 0) return false;

  const start = timeToMinutes(time);
  return (
    start >= hours.startMinutes &&
    start + durationMinutes <= hours.endMinutes
  );
}
