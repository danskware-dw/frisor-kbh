"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { CheckCircle2, QrCode, RefreshCw } from "lucide-react";
import type { LoyaltySummary } from "@/lib/loyalty/types";

interface ActiveQr {
  tokenId: string;
  url: string;
  qrDataUrl: string;
  expiresAt: string;
}

interface ClaimedState {
  memberName: string;
  summary: LoyaltySummary;
}

function formatRemaining(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function LiveStampQr() {
  const [qr, setQr] = useState<ActiveQr | null>(null);
  const [claimed, setClaimed] = useState<ClaimedState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const generate = useCallback(async () => {
    setLoading(true);
    setError("");
    setClaimed(null);
    try {
      const response = await fetch("/api/admin/loyalty/qr-token", {
        method: "POST",
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Kunne ikke oprette QR-kode.");
      setQr(body as ActiveQr);
      setNow(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke oprette QR-kode.");
    } finally {
      setLoading(false);
    }
  }, []);

  const remainingMs = qr ? new Date(qr.expiresAt).getTime() - now : 0;
  const expired = Boolean(qr && !claimed && remainingMs <= 0);

  useEffect(() => {
    if (!qr || claimed) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [qr, claimed]);

  useEffect(() => {
    if (!qr || claimed || expired) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/admin/loyalty/qr-token?id=${encodeURIComponent(qr.tokenId)}`,
          { cache: "no-store" },
        );
        if (!res.ok || !active) return;
        const body = await res.json();
        if (body.claimed && active) {
          setClaimed({ memberName: body.memberName, summary: body.summary });
        }
      } catch {
        // Ignore transient network hiccups while polling.
      }
    };
    const timer = window.setInterval(() => void poll(), 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [qr, claimed, expired]);

  return (
    <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Hurtigt stempel ved disken
          </p>
          <h2 className="mt-1 text-2xl font-semibold normal-case text-gray-900">
            Engangs-QR til stempel
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Vis koden til kunden efter betaling. Kunden scanner og får sit
            stempel med det samme på skærmen.
          </p>
        </div>
        <QrCode className="h-7 w-7 shrink-0 text-emerald-700" aria-hidden />
      </div>

      {claimed ? (
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
          <CheckCircle2
            className="mx-auto h-10 w-10 text-emerald-700"
            aria-hidden
          />
          <p className="mt-3 text-lg font-semibold text-emerald-950">
            Stempel givet til {claimed.memberName}!
          </p>
          <p className="mt-1 text-sm text-emerald-800">
            {claimed.summary.availableRewards > 0
              ? `Gratis klipning klar (${claimed.summary.availableRewards} tilgængelig · ${claimed.summary.progress}/5 mod næste)`
              : `Har nu ${claimed.summary.progress} af 5 stempler`}
          </p>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={loading}
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden
            />
            Lav ny QR-kode til næste kunde
          </button>
        </div>
      ) : qr && !expired ? (
        <div className="mt-6 flex flex-col items-center rounded-xl border border-gray-200 bg-gray-50 p-5 text-center">
          <div className="rounded-xl bg-white p-3 shadow-sm">
            <Image
              src={qr.qrDataUrl}
              width={260}
              height={260}
              alt="Engangs QR-kode til øjeblikkeligt stempel"
              unoptimized
              className="h-auto w-60 max-w-full"
            />
          </div>
          <p className="mt-4 text-sm font-semibold text-emerald-800">
            Gyldig i {formatRemaining(remainingMs)} · Virker kun én gang
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Venter på at kunden scanner med sit kamera…
          </p>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={loading}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden
            />
            Opret ny kode
          </button>
        </div>
      ) : (
        <div className="mt-6 text-center">
          {expired && (
            <p className="mb-3 text-sm font-medium text-amber-700">
              Den forrige QR-kode udløb uden at blive scannet.
            </p>
          )}
          <button
            type="button"
            onClick={() => void generate()}
            disabled={loading}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3.5 text-base font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <QrCode className="h-5 w-5" aria-hidden />
            {loading ? "Opretter QR-kode…" : "Vis engangs-QR til stempel"}
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
    </section>
  );
}
