// Limits how many bookings the admin pages load at once.
import { addDays } from "./dashboard-stats";

export const BOOKINGS_PER_PAGE = 50;
export const CALENDAR_PAST_DAYS = 90;

/** First day the dashboard calendar loads: the Monday of the week 90 days ago. */
export function calendarStartDate(today: string): string {
  const start = addDays(today, -CALENDAR_PAST_DAYS);
  const weekday = new Date(`${start}T12:00:00Z`).getUTCDay();
  return addDays(start, weekday === 0 ? -6 : 1 - weekday);
}

/** Reads ?side=2 safely and keeps it inside the pages that exist. */
export function getPagination(side: string | string[] | undefined, total: number) {
  const pageCount = Math.max(1, Math.ceil(total / BOOKINGS_PER_PAGE));
  const requested = typeof side === "string" && /^\d{1,6}$/.test(side) ? Number(side) : 1;
  const page = Math.min(Math.max(requested, 1), pageCount);
  const offset = (page - 1) * BOOKINGS_PER_PAGE;
  return {
    page,
    pageCount,
    offset,
    from: total === 0 ? 0 : offset + 1,
    to: Math.min(offset + BOOKINGS_PER_PAGE, total),
  };
}
