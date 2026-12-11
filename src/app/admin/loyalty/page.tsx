import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { loyaltyEnabled } from "@/lib/loyalty/config";
import {
  listMembersForAdmin,
  listPendingRequestsForAdmin,
} from "@/lib/loyalty/queries";
import { LoyaltyPendingRequests } from "@/components/admin/LoyaltyPendingRequests";
import { NewMemberForm } from "@/components/admin/NewMemberForm";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const admin = await requireAdmin();
  if (admin.role !== "admin")
    return <p>Kun administratorer har adgang til kundeklubben.</p>;
  if (!loyaltyEnabled())
    return (
      <div>
        <h1 className="text-2xl normal-case text-gray-900">Kundeklub</h1>
        <p className="mt-3 text-gray-600">
          Kundeklubben er ikke aktiveret endnu. Eksisterende stempler er gemt.
        </p>
      </div>
    );
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const [members, pending] = await Promise.all([
    listMembersForAdmin({ query: q, page }, admin.id),
    listPendingRequestsForAdmin(admin.id),
  ]);
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold normal-case tracking-tight text-gray-900">
            Kundeklub
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Dine faste kunder. Deres besøg, stempler og næste belønning.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/admin/loyalty/qr"
            className="rounded-lg bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Vis engangs-QR &amp; skilt
          </Link>
        </div>
      </header>
      <NewMemberForm />
      <LoyaltyPendingRequests initial={JSON.parse(JSON.stringify(pending))} />
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold normal-case text-gray-900">
              Kunder
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {members.total} {members.total === 1 ? "kunde" : "kunder"} · gemt
              på tværs af besøg
            </p>
          </div>
          <form className="flex gap-2" role="search">
            <input
              name="q"
              defaultValue={q}
              aria-label="Søg kunder efter navn, telefon eller e-mail"
              placeholder="Navn, telefon eller e-mail"
              inputMode="search"
              maxLength={120}
              className="min-w-0 rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900"
            />
            <button className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white">
              Søg
            </button>
          </form>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
              <tr>
                <th className="px-5 py-3">Kunde</th>
                <th className="px-5 py-3">Stempler</th>
                <th className="px-5 py-3">Gratis klipninger</th>
                <th className="px-5 py-3">Seneste besøg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {members.rows.map((m) => (
                <tr key={m.memberId} className="hover:bg-gray-50">
                  <td className="px-5 py-4">
                    <Link
                      href={`/admin/loyalty/${m.memberId}`}
                      className="font-semibold text-gray-900 underline decoration-gray-300 underline-offset-4"
                    >
                      {m.name}
                    </Link>
                    <span className="mt-1 block text-gray-500">{m.email}</span>
                    {m.phone && (
                      <span className="block text-gray-500">{m.phone}</span>
                    )}
                  </td>
                  <td className="px-5 py-4 font-semibold text-gray-900">
                    {m.stampBalance}
                    <span className="font-normal text-gray-400"> / 5</span>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={
                        m.availableRewards
                          ? "rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800"
                          : "text-gray-400"
                      }
                    >
                      {m.availableRewards}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-gray-500">
                    {m.lastVisitAt
                      ? new Date(m.lastVisitAt).toLocaleDateString("da-DK", {
                          timeZone: "Europe/Copenhagen",
                        })
                      : "Intet besøg endnu"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!members.rows.length && (
            <p className="p-8 text-center text-sm text-gray-500">
              {q
                ? "Ingen kunder matcher din søgning."
                : "Når en kunde opretter sig, bliver navn, e-mail og stempler vist her."}
              {q && (
                <span className="mt-2 block">
                  Er det en ny kunde? Brug &quot;Ny kunde i klubben&quot;
                  ovenfor.
                </span>
              )}
            </p>
          )}
        </div>
        <nav
          aria-label="Kundesider"
          className="flex justify-between border-t border-gray-200 p-4 text-sm text-emerald-700"
        >
          {page > 1 ? (
            <Link
              href={`/admin/loyalty?q=${encodeURIComponent(q)}&page=${page - 1}`}
            >
              Forrige side
            </Link>
          ) : (
            <span />
          )}
          <span className="text-gray-500">Side {page}</span>
          {page * 25 < members.total ? (
            <Link
              href={`/admin/loyalty?q=${encodeURIComponent(q)}&page=${page + 1}`}
            >
              Næste side
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </section>
    </div>
  );
}
