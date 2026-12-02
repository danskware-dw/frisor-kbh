import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getMemberDetail } from "@/lib/loyalty/queries";
import { loyaltyEnabled } from "@/lib/loyalty/config";
import { LoyaltyVisitControls } from "@/components/admin/LoyaltyVisitControls";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireAdmin();
  if (admin.role !== "admin" || !loyaltyEnabled()) notFound();
  const { id } = await params;
  const data = await getMemberDetail(id, admin.id);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/admin/loyalty"
        className="text-sm text-emerald-700 underline"
      >
        Tilbage til kundeklubben
      </Link>
      <header className="rounded-xl border border-gray-200 bg-white p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Kundekort
        </p>
        <h1 className="mt-2 text-3xl font-semibold normal-case text-gray-900">
          {data.member.name}
        </h1>
        <p className="mt-2 break-all text-gray-500">{data.member.email}</p>
        {data.member.phone && (
          <p className="mt-1 text-sm text-gray-500">{data.member.phone}</p>
        )}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-gray-100 pt-5">
          <div>
            <dt className="text-sm text-gray-500">Gemte stempler</dt>
            <dd className="mt-1 text-3xl font-semibold text-gray-900">
              {data.summary.stampBalance}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Gratis klipninger</dt>
            <dd className="mt-1 text-3xl font-semibold text-emerald-700">
              {data.summary.availableRewards}
            </dd>
          </div>
        </dl>
      </header>
      <LoyaltyVisitControls
        memberId={id}
        summary={data.summary}
        bookings={JSON.parse(JSON.stringify(data.bookings))}
        visits={JSON.parse(JSON.stringify(data.visits))}
        requests={JSON.parse(JSON.stringify(data.requests))}
      />
    </div>
  );
}
