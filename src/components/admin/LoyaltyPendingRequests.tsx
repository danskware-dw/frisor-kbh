"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Gift, RefreshCw, Users } from "lucide-react";
import { useLiveData } from "@/components/loyalty/useLiveData";
import type { PendingRow } from "@/lib/loyalty/types";
export async function loyaltyMutation(body: unknown) {
  const response = await fetch("/api/admin/loyalty", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error ?? "Handlingen kunne ikke gennemføres.");
}
export function LoyaltyPendingRequests({
  initial = [],
  compact = false,
}: {
  initial?: PendingRow[];
  compact?: boolean;
}) {
  const { data, error, refresh, loading } = useLiveData<PendingRow[]>(
    "/api/admin/loyalty/requests",
    initial,
  );
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");
  const router = useRouter();
  async function resolve(row: PendingRow, decision: "approve" | "reject") {
    if (
      decision === "approve" &&
      row.kind === "reward" &&
      !window.confirm(
        "Indløs én gratis standardklipning? Skæg og ekstra behandlinger betales separat.",
      )
    )
      return;
    setBusy(row.id);
    setActionError("");
    try {
      await loyaltyMutation({
        action: "resolve",
        requestId: row.id,
        decision,
        paidConfirmed: row.kind === "stamp",
        haircutConfirmed: row.kind === "reward",
      });
      await refresh();
      router.refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Prøv igen.");
    } finally {
      setBusy("");
    }
  }
  if(!data)return <p role="status" className="p-4 text-sm text-gray-600">Log ind igen for at se anmodninger.</p>;
  if (compact)
    return (
      <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
        <Link
          href="/admin/loyalty"
          className="flex items-center justify-between gap-4 text-emerald-950"
        >
          <span className="flex items-center gap-3">
            <Users className="h-5 w-5" aria-hidden />
            <span className="font-semibold">
              Kundeklub ·{" "}
              {error
                ? "Se anmodninger"
                : `${data.length}${data.length === 100 ? "+" : ""} afventer godkendelse`}
            </span>
          </span>
          <span className="text-sm underline">Åbn</span>
        </Link>
      </section>
    );
  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 p-5">
        <div>
          <h2 className="text-lg font-semibold normal-case text-gray-900">
            Afventer godkendelse{" "}
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-sm text-amber-900">
              {data.length}
            </span>
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Godkend først, når kunden har været her og betalt.
          </p>
        </div>
        <button
          onClick={() => void refresh()}
          disabled={loading}
          aria-label="Opdater anmodninger"
          className="rounded-lg border border-gray-200 p-3 text-gray-600 hover:bg-gray-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>
      {(actionError || error) && (
        <p
          role="alert"
          className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
        >
          {actionError || error}
        </p>
      )}
      <div aria-live="polite" className="divide-y divide-gray-100">
        {data.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Ingen anmodninger lige nu. Nye anmodninger vises her, når kunder
            scanner QR-koden.
          </div>
        ) : (
          data.map((row) => (
            <article
              key={row.id}
              className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0">
                <Link
                  href={`/admin/loyalty/${row.memberId}`}
                  className="font-semibold text-gray-900 underline decoration-gray-300 underline-offset-4"
                >
                  {row.name}
                </Link>
                <p className="mt-1 break-all text-sm text-gray-500">
                  {row.email}
                </p>
                <p className="mt-2 text-sm text-gray-700">
                  {row.stampBalance} stempler · {row.availableRewards} gratis
                  klipninger{" "}
                  <span className="text-gray-400">
                    ·{" "}
                    {new Date(row.submittedAt).toLocaleTimeString("da-DK", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Europe/Copenhagen",
                    })}
                  </span>
                </p>
                {row.kind === "reward" && (
                  <p className="mt-2 flex items-center gap-1 text-sm font-medium text-emerald-700">
                    <Gift className="h-4 w-4" />
                    Ønsker at bruge en gratis klipning
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  disabled={Boolean(busy)}
                  onClick={() => resolve(row, "approve")}
                  className="min-h-11 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {busy === row.id
                    ? "Gemmer…"
                    : row.kind === "stamp"
                      ? "Godkend betalt besøg"
                      : "Indløs gratis klipning"}
                </button>
                <button
                  disabled={Boolean(busy)}
                  onClick={() => resolve(row, "reject")}
                  className="min-h-11 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Afvis
                </button>
                <Link
                  href={`/admin/loyalty/${row.memberId}`}
                  className="flex min-h-11 items-center px-2 text-sm text-emerald-700 underline"
                >
                  Se besøg
                </Link>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
