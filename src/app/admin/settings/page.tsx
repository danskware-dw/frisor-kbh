import { siteConfig } from "@/data/site";
import { getDb } from "@/lib/db/client";
import { adminUsers, employees } from "@/lib/db/schema";
import { asc, desc } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth/admin";
import { AdminStatusControl } from "@/components/admin/AdminStatusControl";
import { EmployeeStatusControl } from "@/components/admin/EmployeeStatusControl";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const currentAdmin = await requireAdmin();
  const db = getDb();
  
  const [users, staffMembers] = await Promise.all([
    db.select().from(adminUsers).orderBy(desc(adminUsers.createdAt)),
    db.select().from(employees).orderBy(asc(employees.createdAt)),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Indstillinger</h1>
        <p className="mt-1 text-sm text-gray-500">
          Se salonens oplysninger, og styr medarbejdere og adgang.
        </p>
      </div>

      {/* General Settings */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50/50 px-6 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Generelle oplysninger</h2>
          <p className="mt-1 text-sm text-gray-500">Oplysningerne kan kun ændres af udvikleren.</p>
        </div>
        
        <div className="p-6">
          <dl className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {[
              ["Salonens navn", siteConfig.businessName],
              ["Kontakt-e-mail", siteConfig.contact.email],
              ["Valuta", "DKK – danske kroner"],
              ["Bookingfrist", "Kan bookes, indtil tiden starter"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm font-medium text-gray-500">{label}</dt>
                <dd className="mt-1 text-sm text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Booking employees */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50/50 px-6 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Bookingmedarbejdere</h2>
          <p className="mt-1 text-sm text-gray-500">
            Styr hvem kunder kan vælge, når de bestiller en tid.
          </p>
        </div>

        {staffMembers.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-gray-500">Ingen bookingmedarbejdere fundet.</p>
          </div>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-left max-md:block text-sm text-gray-500">
              <thead className="max-md:sr-only bg-white text-xs uppercase text-gray-400">
                <tr>
                  <th scope="col" className="px-6 py-3 font-semibold">Navn</th>
                  <th scope="col" className="px-6 py-3 font-semibold">Booking</th>
                  <th scope="col" className="px-6 py-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="max-md:block divide-y divide-gray-100 bg-white">
                {staffMembers.map((employee) => (
                  <tr key={employee.id} className="max-md:flex max-md:flex-col max-md:gap-1.5 max-md:px-6 max-md:py-4 transition-colors hover:bg-gray-50/50">
                    <td className="md:whitespace-nowrap max-md:block max-md:break-words max-md:p-0 px-6 py-4">
                      <div className="font-medium text-gray-900">{employee.name}</div>
                    </td>
                    <td className="max-md:block max-md:break-words max-md:p-0 px-6 py-4">
                      {employee.active ? "Synlig for kunder" : "Skjult for kunder"}
                    </td>
                    <td className="md:whitespace-nowrap max-md:block max-md:break-words max-md:p-0 px-6 py-4 md:text-right">
                      <EmployeeStatusControl
                        employee={{
                          id: employee.id,
                          name: employee.name,
                          active: employee.active,
                        }}
                        canManage={currentAdmin.role === "admin"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Administrator access */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50/50 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Adgang til admin</h2>
            <p className="mt-1 text-sm text-gray-500">
              Separate login-konti til administration. Dette er ikke bookingmedarbejdere.
            </p>
          </div>
        </div>
        
        {users.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-gray-500">Ingen administratorer fundet i databasen.</p>
          </div>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-left max-md:block text-sm text-gray-500">
              <thead className="max-md:sr-only bg-white text-xs uppercase text-gray-400">
                <tr>
                  <th scope="col" className="px-6 py-3 font-semibold">Navn</th>
                  <th scope="col" className="px-6 py-3 font-semibold">E-mail</th>
                  <th scope="col" className="px-6 py-3 font-semibold">Rolle</th>
                  <th scope="col" className="px-6 py-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="max-md:block divide-y divide-gray-100 bg-white">
                {users.map((user) => (
                  <tr key={user.id} className="max-md:flex max-md:flex-col max-md:gap-1.5 max-md:px-6 max-md:py-4 hover:bg-gray-50/50 transition-colors">
                    <td className="md:whitespace-nowrap max-md:block max-md:break-words max-md:p-0 px-6 py-4">
                      <div className="font-medium text-gray-900">{user.fullName}</div>
                    </td>
                    <td className="md:whitespace-nowrap max-md:block max-md:break-words max-md:p-0 px-6 py-4">
                      {user.email}
                    </td>
                    <td className="md:whitespace-nowrap max-md:block max-md:break-words max-md:p-0 px-6 py-4 capitalize">
                      {user.role === "admin" ? "Administrator" : "Leder"}
                    </td>
                    <td className="md:whitespace-nowrap max-md:block max-md:break-words max-md:p-0 px-6 py-4 md:text-right">
                      <AdminStatusControl
                        user={{
                          id: user.id,
                          fullName: user.fullName,
                          isActive: user.isActive,
                        }}
                        canManage={currentAdmin.role === "admin"}
                        isCurrent={currentAdmin.id === user.id}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
