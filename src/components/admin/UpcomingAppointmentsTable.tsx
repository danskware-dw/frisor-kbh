import Link from "next/link";
import type { DashboardBooking } from "@/lib/admin/dashboard-stats";

const statusLabels: Record<string, string> = {
  confirmed: "Bekræftet",
  pending: "Afventer",
  completed: "Afsluttet",
  cancelled: "Aflyst",
};

const statusStyles: Record<string, string> = {
  confirmed: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  completed: "bg-gray-50 text-gray-700 ring-gray-500/20",
  pending: "bg-yellow-50 text-yellow-800 ring-yellow-600/20",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${statusStyles[status] ?? statusStyles.pending}`}>
      {statusLabels[status] ?? status}
    </span>
  );
}

export function UpcomingAppointmentsTable({ appointments }: { appointments: DashboardBooking[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-baseline justify-between gap-3 border-b border-gray-200 px-4 py-4 sm:px-6 sm:py-5">
        <h3 className="text-base font-semibold leading-6 text-gray-900">Dagens aftaler</h3>
        <Link href="/admin/bookings" className="text-sm font-semibold text-emerald-700 hover:underline">
          Alle bookinger
        </Link>
      </div>

      {appointments.length === 0 ? (
        <p className="p-8 text-center text-sm text-gray-500">Ingen aftaler i dag.</p>
      ) : (
        <>
          <div className="divide-y divide-gray-200 sm:hidden">
            {appointments.map((appt) => (
              <Link key={appt.id} href={`/admin/bookings/${appt.id}`} className="block p-4 hover:bg-gray-50">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">{appt.customerName}</p>
                    <p className="mt-1 text-sm text-gray-500">
                      kl. {appt.time} · {appt.treatmentName} · {appt.employeeName}
                    </p>
                  </div>
                  <StatusBadge status={appt.status} />
                </div>
              </Link>
            ))}
          </div>
          <div className="hidden overflow-x-auto sm:block">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="py-3.5 pl-6 pr-3 text-left text-sm font-semibold text-gray-900">Tid</th>
                  <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Kunde</th>
                  <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Behandling</th>
                  <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Frisør</th>
                  <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {appointments.map((appt) => (
                  <tr key={appt.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap py-4 pl-6 pr-3 text-sm font-medium text-gray-900 tabular-nums">
                      <Link href={`/admin/bookings/${appt.id}`} className="hover:underline">{appt.time}</Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-900">
                      <Link href={`/admin/bookings/${appt.id}`} className="hover:underline">{appt.customerName}</Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500">{appt.treatmentName}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500">{appt.employeeName}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm"><StatusBadge status={appt.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
