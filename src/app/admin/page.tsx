import { loyaltyEnabled } from "@/lib/loyalty/config";
import { LoyaltyPendingRequests } from "@/components/admin/LoyaltyPendingRequests";
import { Banknote, CalendarClock, CalendarDays, Users } from "lucide-react";
import { asc, count, eq, gte, sql } from "drizzle-orm";
import { Scorecard } from "@/components/admin/Scorecard";
import { BookingTrendsChart } from "@/components/admin/BookingTrendsChart";
import { ServicePopularityChart } from "@/components/admin/ServicePopularityChart";
import { UpcomingAppointmentsTable } from "@/components/admin/UpcomingAppointmentsTable";
import { AdminBookingCalendar } from "@/components/admin/AdminBookingCalendar";
import { getDateKeyInTimeZone } from "@/lib/booking/business-hours";
import { buildDashboardStats, formatKroner } from "@/lib/admin/dashboard-stats";
import { calendarStartDate } from "@/lib/admin/booking-lists";
import { getDb } from "@/lib/db/client";
import { bookings, customers } from "@/lib/db/schema";
import { SalonClosures } from "@/components/admin/SalonClosures";
import { listAdminSalonClosures } from "@/lib/booking/salon-closures";
import { requireAdmin } from "@/lib/auth/admin";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [currentAdmin, closures] = await Promise.all([requireAdmin(), listAdminSalonClosures()]);
  const db = getDb();
  const today = getDateKeyInTimeZone();
  const calendarStart = calendarStartDate(today);
  const calendarQuery = db
    .select({
      id: bookings.id,
      date: bookings.date,
      time: bookings.time,
      durationMinutes: bookings.durationMinutes,
      treatmentName: bookings.treatmentName,
      employeeName: bookings.employeeName,
      status: bookings.status,
      priceLabel: bookings.priceLabel,
      customerName: customers.name,
    })
    .from(bookings)
    .leftJoin(customers, eq(bookings.customerId, customers.id))
    .where(gte(bookings.date, calendarStart))
    .orderBy(asc(bookings.date), asc(bookings.time));
  const [calendarRows, [newCustomers]] = await Promise.all([
    calendarQuery,
    db
      .select({ total: count() })
      .from(customers)
      .where(sql`${customers.createdAt} >= now() - interval '30 days'`),
  ]);

  const calendarAppointments = calendarRows.map((row) => ({
    ...row,
    customerName: row.customerName ?? "Ukendt kunde",
  }));
  const stats = buildDashboardStats(calendarAppointments, today);

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Overblik</h1>
        <p className="mt-1 text-sm text-gray-500">
          Dagens bookinger og de kommende aftaler i salonen.
        </p>
      </div>

      {loyaltyEnabled() && currentAdmin.role === "admin" && <LoyaltyPendingRequests compact />}
      <SalonClosures closures={closures} today={today} canManage={currentAdmin.role === "admin"} />

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
        <Scorecard
          title="Bookinger i dag"
          value={String(stats.todayCount)}
          hint="Uden aflyste"
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
        />
        <Scorecard
          title="Forventet omsætning i dag"
          value={formatKroner(stats.todayRevenue)}
          hint="Ud fra priserne på dagens bookinger"
          icon={<Banknote className="h-5 w-5" aria-hidden="true" />}
        />
        <Scorecard
          title="Kommende bookinger"
          value={String(stats.upcomingWeek)}
          hint="De næste 7 dage efter i dag"
          icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
        />
        <Scorecard
          title="Nye kunder"
          value={String(newCustomers.total)}
          hint="De sidste 30 dage"
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
        />
      </div>

      <AdminBookingCalendar
        appointments={calendarAppointments}
        today={today}
        earliestDate={calendarStart}
      />

      {/* Charts Row */}
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <BookingTrendsChart data={stats.lastSevenDays} />
        </div>
        <div>
          <ServicePopularityChart data={stats.servicePopularity} />
        </div>
      </div>

      {/* Table Row */}
      <div>
        <UpcomingAppointmentsTable appointments={stats.todaysAppointments} />
      </div>
    </div>
  );
}
