"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { loyaltyMutation } from "./LoyaltyPendingRequests";
import type { LoyaltyRequest, LoyaltySummary } from "@/lib/loyalty/types";
type Booking = {
  id: string;
  date: string;
  time: string;
  treatment_name: string;
  visit_id: string | null;
};
export type Visit = {
  id: string;
  kind: string;
  happened_at: string;
  voided_at: string | null;
  void_reason: string | null;
  actor_name: string;
  booking_ids: string[];
};
const field =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900";
const button =
  "min-h-11 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50";
export function LoyaltyVisitControls({
  memberId,
  summary,
  bookings,
  visits,
  requests,
}: {
  memberId: string;
  summary: LoyaltySummary;
  bookings: Booking[];
  visits: Visit[];
  requests: LoyaltyRequest[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const pending = requests.find((r) => r.status === "pending");
  async function run(body: unknown) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await loyaltyMutation(body);
      setMessage("Gemt. Kundens kort er opdateret.");
      setRequestId(crypto.randomUUID());
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Prøv igen.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function record(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const f = new FormData(form);
    const kind = String(f.get("kind"));
    if (
      !window.confirm(
        kind === "paid"
          ? "Bekræft, at kunden har gennemført og betalt for dette besøg. Flere behandlinger i samme besøg giver ét stempel."
          : "Indløs én gratis standardklipning? Dette besøg giver ikke et nyt stempel.",
      )
    )
      return;
    const body = {
      bookingIds: f.getAll("bookingIds"),
      paidConfirmed: kind === "paid",
      haircutConfirmed: kind === "reward",
      separateVisitConfirmed: f.get("separateVisit") === "yes",
    };
    const ok = await run(
      pending
        ? {
            action: "resolve",
            requestId: pending.id,
            decision: "approve",
            ...body,
          }
        : { action: "record", memberId, requestId, kind, ...body },
    );
    if (ok) form.reset();
  }
  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          {message}
        </p>
      )}
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-lg font-semibold normal-case text-gray-900">
          {pending ? "Godkend kundens anmodning" : "Registrer et besøg"}
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Vælg alle bookinger fra samme besøg. Ved drop-in kan du fortsætte uden
          en booking.
        </p>
        <form onSubmit={record} className="mt-5 space-y-4">
          <label className="block text-sm font-medium text-gray-700">
            Besøgstype
            <select
              name="kind"
              className={`${field} mt-2`}
              defaultValue={pending?.kind === "reward" ? "reward" : "paid"}
              key={pending?.id ?? "manual"}
              disabled={Boolean(pending)}
            >
              <option value="paid">Betalt besøg · +1 stempel</option>
              <option value="reward" disabled={!summary.availableRewards}>
                Gratis standardklipning · brug 5 stempler
              </option>
            </select>
            {pending && (
              <input
                type="hidden"
                name="kind"
                value={pending.kind === "reward" ? "reward" : "paid"}
              />
            )}
          </label>
          <fieldset className="max-h-60 space-y-2 overflow-auto">
            <legend className="mb-2 text-sm font-medium text-gray-700">
              Bookinger fra dette besøg
            </legend>
            {bookings.filter((b) => !b.visit_id).length ? (
              bookings
                .filter((b) => !b.visit_id)
                .map((b) => (
                  <label
                    key={b.id}
                    className="flex items-start gap-3 rounded-lg border border-gray-200 p-3 text-sm text-gray-700"
                  >
                    <input
                      type="checkbox"
                      name="bookingIds"
                      value={b.id}
                      className="mt-1 h-4 w-4 accent-emerald-700"
                    />
                    <span>
                      {b.treatment_name}
                      <span className="mt-1 block text-xs text-gray-500">
                        {b.date} kl. {b.time} · {b.id}
                      </span>
                    </span>
                  </label>
                ))
            ) : (
              <p className="text-sm text-gray-500">
                Ingen afsluttede, uregistrerede bookinger.
              </p>
            )}
          </fieldset>
          {pending?.kind === "stamp" && visits.some((v) => !v.voided_at) && (
            <label className="flex items-start gap-3 text-sm text-gray-700">
              <input
                type="checkbox"
                name="separateVisit"
                value="yes"
                className="mt-1 h-4 w-4 accent-emerald-700"
              />
              Dette er et nyt, separat besøg. Det er ikke en ekstra behandling
              fra et besøg, der allerede er registreret.
            </label>
          )}
          <button disabled={busy} className={button}>
            {busy
              ? "Gemmer…"
              : pending
                ? "Godkend dette besøg"
                : "Bekræft og gem besøget"}
          </button>
        </form>
      </section>
      {pending &&
        visits.some(
          (v) =>
            !v.voided_at &&
            v.kind === (pending.kind === "stamp" ? "paid" : "reward"),
        ) && (
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="text-lg font-semibold normal-case text-gray-900">
              Er besøget allerede registreret?
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Knyt anmodningen til det rigtige besøg. Der tilføjes ikke et
              ekstra stempel.
            </p>
            <form
              className="mt-4 flex flex-col gap-3 sm:flex-row"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                await run({
                  action: "resolve",
                  requestId: pending.id,
                  decision: "approve",
                  existingVisitId: f.get("existingVisitId"),
                });
              }}
            >
              <select
                required
                name="existingVisitId"
                aria-label="Allerede registreret besøg"
                className={field}
              >
                <option value="">Vælg besøg</option>
                {visits
                  .filter(
                    (v) =>
                      !v.voided_at &&
                      v.kind === (pending.kind === "stamp" ? "paid" : "reward"),
                  )
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {new Date(v.happened_at).toLocaleString("da-DK", {
                        timeZone: "Europe/Copenhagen",
                      })}{" "}
                      · {v.kind === "paid" ? "Betalt besøg" : "Gratis klipning"}
                    </option>
                  ))}
              </select>
              <button disabled={busy} className={`${button} shrink-0`}>
                Knyt til besøg
              </button>
            </form>
          </section>
        )}
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-200 p-5">
          <h2 className="text-lg font-semibold normal-case text-gray-900">
            Besøgshistorik
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Seneste 100 besøg. Rettelser bevarer den oprindelige registrering.
          </p>
        </div>
        <div className="divide-y divide-gray-100">
          {!visits.length ? (
            <p className="p-5 text-sm text-gray-500">
              Ingen godkendte besøg endnu.
            </p>
          ) : (
            visits.map((v) => (
              <div key={v.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p
                      className={`font-semibold ${v.voided_at ? "text-gray-400 line-through" : "text-gray-900"}`}
                    >
                      {v.kind === "paid"
                        ? "Betalt besøg · +1 stempel"
                        : "Gratis klipning · −5 stempler"}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                      {new Date(v.happened_at).toLocaleString("da-DK", {
                        timeZone: "Europe/Copenhagen",
                      })}{" "}
                      · {v.actor_name}
                    </p>
                    {v.booking_ids.length > 0 && (
                      <p className="mt-1 break-all text-xs text-gray-500">
                        Bookinger: {v.booking_ids.join(", ")}
                      </p>
                    )}
                    {v.voided_at && (
                      <p className="mt-2 text-sm text-red-700">
                        Annulleret: {v.void_reason}
                      </p>
                    )}
                  </div>
                  {!v.voided_at && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        const reason = window.prompt(
                          "Hvorfor skal registreringen annulleres?",
                        );
                        if (reason?.trim())
                          void run({ action: "void", visitId: v.id, reason });
                      }}
                      className="min-h-11 text-sm text-red-700 underline"
                    >
                      Ret fejlregistrering
                    </button>
                  )}
                </div>
                {!v.voided_at &&
                  v.kind !== "reward" &&
                  bookings.some((b) => !b.visit_id) && (
                    <details className="text-sm text-gray-600">
                      <summary className="min-h-10 cursor-pointer py-2">
                        Knyt en ekstra booking til samme besøg
                      </summary>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          await run({
                            action: "attach",
                            visitId: v.id,
                            bookingIds: [f.get("bookingId")],
                          });
                        }}
                        className="mt-2 flex flex-col gap-2 sm:flex-row"
                      >
                        <select
                          name="bookingId"
                          required
                          aria-label="Ekstra booking"
                          className={field}
                        >
                          <option value="">Vælg booking</option>
                          {bookings
                            .filter((b) => !b.visit_id)
                            .map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.date} · {b.treatment_name}
                              </option>
                            ))}
                        </select>
                        <button
                          disabled={busy}
                          className={`${button} shrink-0`}
                        >
                          Knyt til besøg
                        </button>
                      </form>
                    </details>
                  )}
              </div>
            ))
          )}
        </div>
      </section>
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-lg font-semibold normal-case text-gray-900">
          Anmodninger
        </h2>
        <ul className="mt-3 divide-y divide-gray-100">
          {requests.length ? (
            requests.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap justify-between gap-2 py-3 text-sm text-gray-600"
              >
                <span>
                  {r.kind === "stamp" ? "Stempel" : "Gratis klipning"} ·{" "}
                  {new Date(r.submittedAt).toLocaleString("da-DK", {
                    timeZone: "Europe/Copenhagen",
                  })}
                </span>
                <span>
                  {
                    {
                      pending: "Afventer",
                      approved: "Godkendt",
                      rejected: "Afvist",
                      expired: "Udløbet",
                    }[r.status]
                  }
                </span>
              </li>
            ))
          ) : (
            <li className="text-sm text-gray-500">Ingen anmodninger endnu.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
