"use client";
import { useState, useRef } from "react";
import { Scissors, Gift, Check, RefreshCw } from "lucide-react";
import { useLiveData } from "./useLiveData";
import type { CardView } from "@/lib/loyalty/types";
const statusText = {
  pending: "Afventer Ahmads godkendelse",
  approved: "Dit besøg er godkendt",
  rejected: "Anmodningen blev afvist. Tal med Ahmad i salonen.",
  expired: "Anmodningen er udløbet. Du kan sende en ny, når du er i salonen.",
};
export function LoyaltyCard({
  initial,
  canRequest = false,
}: {
  initial: CardView;
  canRequest?: boolean;
}) {
  const { data, error, loading, refresh } = useLiveData(
    "/api/loyalty/card",
    initial,
  );
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const intent = useRef<{ id: string; kind: "stamp" | "reward" } | null>(null);
  if (!data) return <p role="status">Log ind igen for at se dit kort.</p>;
  const ready = data.summary.availableRewards > 0;
  const filled = ready ? 5 : data.summary.progress;
  const pending = data.request?.status === "pending";
  // A brand-new member has no stamps and nothing redeemed yet.
  const isNew = data.summary.stampBalance === 0 && !data.request;
  const surplus = ready ? data.summary.progress : 0;
  async function request(kind: "stamp" | "reward") {
    if (!data) return;
    setBusy(true);
    setActionError("");
    const storageKey = `loyalty-intent:${data.summary.memberId}`;
    if (!intent.current) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
        if (saved?.id && saved.kind === kind) intent.current = saved;
      } catch {}
    }
    if (!intent.current || intent.current.kind !== kind)
      intent.current = { id: crypto.randomUUID(), kind };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(intent.current));
    } catch {}
    try {
      const response = await fetch("/api/loyalty/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          intentId: intent.current.id,
          expectedMemberId: data.summary.memberId,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      intent.current = null;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      await refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Prøv igen.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      <section
        className="overflow-hidden rounded-2xl border border-[#647e68] bg-[#ece9df] text-[#173c36] shadow-xl"
        aria-label="Dit personlige stempelkort"
      >
        <div className="flex items-start justify-between border-b border-[#173c36]/15 px-6 py-6 sm:px-8">
          <div>
            <p className="text-xs font-semibold tracking-[.16em]">FRISØR KBH</p>
            <p className="mt-2 font-[family-name:var(--font-heading)] text-3xl">
              {isNew ? "Velkommen i klubben." : "Godt at se dig igen."}
            </p>
          </div>
          <Scissors className="mt-1 h-7 w-7 shrink-0" aria-hidden />
        </div>
        <div className="px-6 py-8 sm:px-8">
          <p className="text-sm">Dit kort, {data.name.split(" ")[0]}</p>
          <p className="mt-1 text-sm text-[#173c36]/70 break-all">
            {data.email}
          </p>
          <div className="relative my-7">
            <div
              className="grid grid-cols-6 gap-2 sm:gap-3"
              aria-label={`${data.summary.stampBalance} stempler. ${data.summary.availableRewards} gratis klipninger.`}
            >
              {Array.from({ length: 5 }, (_, i) => (
                <div
                  key={i}
                  className="flex flex-col items-center gap-1.5"
                  aria-hidden
                >
                  <div
                    className={`flex aspect-square w-full items-center justify-center rounded-full border-2 ${i < filled ? "border-[#173c36] bg-[#173c36] text-[#ece9df]" : "border-dashed border-[#173c36]/30"}`}
                  >
                    {i < filled ? (
                      <Scissors className="h-5 w-5 sm:h-6 sm:w-6" />
                    ) : (
                      <span className="text-xs sm:text-sm text-[#173c36]/55">
                        {i + 1}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#173c36]/60">
                    {i + 1}
                  </span>
                </div>
              ))}
              <div
                className="flex flex-col items-center gap-1.5"
                aria-hidden
              >
                <div
                  className={`flex aspect-square w-full items-center justify-center rounded-full border-2 ${ready ? "border-[#173c36] bg-[#55a09d] text-[#0b0d0d] shadow-[0_0_18px_rgba(85,160,157,0.45)]" : "border-dashed border-[#173c36]/45 bg-[#173c36]/5 text-[#173c36]/70"}`}
                >
                  <Gift className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
                <span
                  className={`text-[11px] font-semibold ${ready ? "text-[#173c36]" : "text-[#173c36]/70"}`}
                >
                  Gratis
                </span>
              </div>
            </div>
            {surplus > 0 && (
              <span
                className="absolute -right-2 -top-3 rounded-full bg-[#b5502f] px-2.5 py-1 text-xs font-bold text-white shadow"
                aria-hidden
              >
                +{surplus}
              </span>
            )}
          </div>
          <div className="flex items-start gap-3 border-t border-[#173c36]/20 pt-5">
            <Gift className="mt-1 h-6 w-6 shrink-0" aria-hidden />
            <div>
              <p className="text-lg font-semibold">
                {ready
                  ? "Din gratis klipning er klar"
                  : `${5 - data.summary.progress} besøg til din gratis klipning`}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[#173c36]/80">
                {ready
                  ? `${data.summary.availableRewards} gratis ${data.summary.availableRewards === 1 ? "klipning" : "klipninger"} · ${data.summary.progress} stempler mod den næste`
                  : "Ét stempel pr. betalt besøg. Klip, skæg eller begge dele."}
              </p>
            </div>
          </div>
        </div>
        <div className="bg-[#173c36] px-6 py-3 text-xs leading-relaxed text-[#ece9df]/90 sm:px-8">
          5 betalte besøg = 1 gratis standardklipning. Skæg og ekstra
          behandlinger betales separat.
        </div>
      </section>
      <div aria-live="polite">
        {data.request && (
          <div
            className={`flex gap-3 rounded-xl border p-4 text-sm ${pending ? "border-amber-400/40 bg-amber-400/10" : "border-brand-light/30 bg-surface"}`}
          >
            <Check className="h-5 w-5 shrink-0" aria-hidden />
            <p>
              {statusText[data.request.status]}
              {pending && (
                <span className="mt-1 block text-text-muted">
                  Anmodning om{" "}
                  {data.request.kind === "stamp"
                    ? "stempel"
                    : "gratis klipning"}
                  . Du behøver ikke scanne igen.
                </span>
              )}
            </p>
          </div>
        )}
      </div>
      {canRequest ? (
        <section className="space-y-3">
          <h2 className="text-xl normal-case">Er du i salonen?</h2>
          <p className="text-sm leading-relaxed text-text-muted">
            Send din anmodning efter besøget. Ahmad godkender den, når du har
            betalt. Har du booket online med samme e-mail, giver Ahmad stemplet
            direkte, så behøver du ikke at gøre noget.
          </p>
          <button
            disabled={busy || pending || loading || Boolean(error)}
            onClick={() => request("stamp")}
            className="loyalty-button w-full"
          >
            {busy
              ? "Sender…"
              : pending
                ? "Afventer godkendelse"
                : "Anmod om stempel"}
          </button>
          {ready && (
            <button
              disabled={busy || pending || loading || Boolean(error)}
              onClick={() => request("reward")}
              className="loyalty-button-secondary w-full"
            >
              Brug min gratis klipning
            </button>
          )}
        </section>
      ) : (
        <p className="text-center text-sm text-text-muted">
          Scan QR-koden i salonen for at anmode om dit næste stempel.
        </p>
      )}
      {(actionError || error) && (
        <p
          role="alert"
          className="rounded-lg border border-red-400/30 p-4 text-sm text-red-300"
        >
          {actionError || error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
        <button
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex min-h-11 items-center gap-2 text-text-muted hover:text-text"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden
          />
          Opdater kort
        </button>
        <a
          href="/booking"
          className="text-brand-light underline underline-offset-4"
        >
          Book din næste tid
        </a>
      </div>
      <form action="/api/loyalty/logout" method="post">
        <button className="min-h-11 text-sm text-text-muted underline underline-offset-4">
          Log ud
        </button>
      </form>
    </div>
  );
}
