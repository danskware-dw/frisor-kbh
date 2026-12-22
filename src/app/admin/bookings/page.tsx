import { getDb } from "@/lib/db/client";
import { bookings, customers } from "@/lib/db/schema";
import { count, desc, eq } from "drizzle-orm";
import { formatDateLabel } from "@/lib/booking-utils";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { BOOKINGS_PER_PAGE, getPagination } from "@/lib/admin/booking-lists";

export const dynamic = "force-dynamic";

const statusStyles = {
  confirmed: { label: "Bekræftet", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  pending: { label: "Afventer", className: "bg-amber-100 text-amber-800 border-amber-200" },
  cancelled: { label: "Aflyst", className: "bg-red-100 text-red-800 border-red-200" },
  completed: { label: "Afsluttet", className: "bg-gray-100 text-gray-800 border-gray-200" },
};

function StatusBadge({ status }: { status: keyof typeof statusStyles }) {
  const { label, className } = statusStyles[status];
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}

const pageLinkClass =
  "inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-4 py-2 font-semibold text-gray-800 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-emerald-600";

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ side?: string | string[] }>;
}) {
  await requireAdmin();
  const db = getDb();
  
  const [{ total }] = await db.select({ total: count() }).from(bookings);
  const { page, pageCount, offset, from, to } = getPagination((await searchParams).side, total);

  const pageBookings = await db
    .select({
      booking: bookings,
      customer: customers,
    })
    .from(bookings)
    .leftJoin(customers, eq(bookings.customerId, customers.id))
    .orderBy(desc(bookings.date), desc(bookings.time), desc(bookings.id))
    .limit(BOOKINGS_PER_PAGE)
    .offset(offset);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Bookinger</h1>
        <p className="mt-1 text-sm text-gray-500">
          Se detaljer og aflys en booking. Aflyste bookinger bliver gemt her.
        </p>
      </div>
      
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {pageBookings.length === 0 ? (
          <div className="p-12 text-center">
            <h2 className="text-lg font-medium text-gray-900">Ingen Bookinger Endnu</h2>
            <p className="mt-2 text-sm text-gray-500">Når kunder booker tid, vil de dukke op her.</p>
          </div>
        ) : (
          <>
          {/* Phones and tablets: one tappable card per booking */}
          <ul className="divide-y divide-gray-200 lg:hidden">
            {pageBookings.map(({ booking, customer }) => (
              <li key={booking.id}>
                <Link
                  href={`/admin/bookings/${encodeURIComponent(booking.id)}`}
                  className="block px-4 py-4 text-sm text-gray-600 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 break-words text-base font-semibold text-gray-900">
                      {customer?.name || "Ukendt Kunde"}
                    </span>
                    <StatusBadge status={booking.status} />
                  </span>
                  <span className="mt-1 block font-medium text-gray-900">
                    {formatDateLabel(booking.date)} kl. {booking.time}
                  </span>
                  <span className="mt-0.5 block">
                    {[booking.treatmentName, booking.priceLabel, booking.employeeName].filter(Boolean).join(" · ")}
                  </span>
                  <span className="mt-2 flex items-center justify-between gap-3">
                    <span>{customer?.phone}</span>
                    <span className="font-semibold text-emerald-700">Se booking</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {/* "relative" keeps the hidden column heading inside the scroll area. */}
          <div className="relative hidden overflow-x-auto lg:block">
            <table className="w-full text-left text-sm text-gray-500">
              <thead className="bg-gray-50 text-xs uppercase text-gray-700">
                <tr>
                  <th scope="col" className="px-6 py-4 font-semibold">Dato & Tid</th>
                  <th scope="col" className="px-6 py-4 font-semibold">Kunde</th>
                  <th scope="col" className="px-6 py-4 font-semibold">Behandling</th>
                  <th scope="col" className="px-6 py-4 font-semibold">Medarbejder</th>
                  <th scope="col" className="px-6 py-4 font-semibold text-right">Status</th>
                  <th scope="col" className="px-6 py-4 font-semibold"><span className="sr-only">Handling</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {pageBookings.map(({ booking, customer }) => {
                  return (
                    <tr key={booking.id} className="hover:bg-gray-50 transition-colors">
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="font-medium text-gray-900">{formatDateLabel(booking.date)}</div>
                        <div className="text-gray-500">{booking.time} ({booking.durationMinutes} min)</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="font-medium text-gray-900">{customer?.name || "Ukendt Kunde"}</div>
                        <div className="text-gray-500">{customer?.phone || ""}</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="text-gray-900">{booking.treatmentName}</div>
                        <div className="text-gray-500">{booking.priceLabel}</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="text-gray-900">{booking.employeeName}</div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        <StatusBadge status={booking.status} />
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <Link href={`/admin/bookings/${encodeURIComponent(booking.id)}`} aria-label={`Se booking for ${customer?.name || "ukendt kunde"}, ${booking.date} kl. ${booking.time}`} className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 px-3 py-2 font-semibold text-emerald-700 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-600">
                          Se booking
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {total > 0 && (
        <nav aria-label="Sider med bookinger" className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">
          <p>
            Viser {from}–{to} af {total} {total === 1 ? "booking" : "bookinger"}
          </p>
          {pageCount > 1 && (
            <div className="flex items-center gap-2">
              {page > 1 && (
                <Link href={`/admin/bookings?side=${page - 1}`} className={pageLinkClass}>
                  Forrige
                </Link>
              )}
              <span className="px-1">Side {page} af {pageCount}</span>
              {page < pageCount && (
                <Link href={`/admin/bookings?side=${page + 1}`} className={pageLinkClass}>
                  Næste
                </Link>
              )}
            </div>
          )}
        </nav>
      )}
    </div>
  );
}
