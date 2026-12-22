// Turns the dashboard's booking rows into the figures shown on /admin.
// Pure functions (no database access) so they are easy to test.

export type DashboardBooking = {
  id: string;
  date: string; // YYYY-MM-DD, Copenhagen date
  time: string; // HH:MM
  status: string;
  treatmentName: string;
  employeeName: string;
  priceLabel: string | null;
  customerName: string;
};

export type DayCount = { date: string; label: string; bookings: number };
export type ServiceCount = { name: string; value: number };

/** Add whole days to a YYYY-MM-DD key without time-zone drift. */
export function addDays(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "200 kr." → 200, "fra 1.200,50 kr" → 1200.5, "Gratis"/null → 0. */
export function parsePriceLabel(label: string | null): number {
  if (!label) return 0;
  const match = label.match(/\d[\d.]*(?:,\d+)?/);
  if (!match) return 0;
  const value = Number(match[0].replace(/\./g, "").replace(",", "."));
  return Number.isFinite(value) ? value : 0;
}

const isActive = (booking: DashboardBooking) => booking.status !== "cancelled";

const weekdayLabel = (dateKey: string) =>
  new Intl.DateTimeFormat("da-DK", { weekday: "short", timeZone: "UTC" })
    .format(new Date(`${dateKey}T12:00:00Z`))
    .replace(".", "");

export function buildDashboardStats(rows: DashboardBooking[], today: string) {
  const active = rows.filter(isActive);

  const todays = active
    .filter((booking) => booking.date === today)
    .sort((a, b) => a.time.localeCompare(b.time));

  const weekEnd = addDays(today, 7);
  const upcomingWeek = active.filter(
    (booking) => booking.date > today && booking.date <= weekEnd
  ).length;

  const lastSevenDays: DayCount[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    return {
      date,
      label: weekdayLabel(date),
      bookings: active.filter((booking) => booking.date === date).length,
    };
  });

  const monthStart = addDays(today, -29);
  const counts = new Map<string, number>();
  for (const booking of active) {
    if (booking.date < monthStart || booking.date > today) continue;
    counts.set(booking.treatmentName, (counts.get(booking.treatmentName) ?? 0) + 1);
  }
  const sorted = [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "da"));
  const servicePopularity: ServiceCount[] = sorted.slice(0, 4);
  const rest = sorted.slice(4).reduce((sum, item) => sum + item.value, 0);
  if (rest > 0) servicePopularity.push({ name: "Andet", value: rest });

  return {
    todaysAppointments: todays,
    todayCount: todays.length,
    todayRevenue: todays.reduce((sum, booking) => sum + parsePriceLabel(booking.priceLabel), 0),
    upcomingWeek,
    lastSevenDays,
    servicePopularity,
  };
}

export function formatKroner(value: number): string {
  return `${new Intl.NumberFormat("da-DK", { maximumFractionDigits: 0 }).format(value)} kr.`;
}
