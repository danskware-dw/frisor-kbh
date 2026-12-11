"use client";
import Image from "next/image";
import { Gift, Printer, Scissors } from "lucide-react";

export function PrintLoyaltyQr({ src, url }: { src: string; url: string }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">
            Printklar til disken (A5 / A4)
          </p>
          <h2 className="mt-1 text-xl font-semibold normal-case text-gray-900">
            Skilt til kundeklubben
          </h2>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-800"
        >
          <Printer className="h-4 w-4" aria-hidden />
          Udskriv skilt
        </button>
      </div>

      <article
        id="salon-loyalty-qr"
        className="overflow-hidden rounded-2xl border-2 border-[#173c36] bg-[#f8f6f0] text-center text-[#173c36] shadow-sm"
      >
        <div className="bg-[#173c36] px-6 py-5 text-[#ece9df]">
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-[#8bc9c6]">
            FRISØR KBH · KUNDEKLUB
          </p>
          <h1 className="mt-2 text-3xl font-semibold normal-case sm:text-4xl">
            Fem besøg. En klipning på os.
          </h1>
        </div>

        <div className="px-6 py-7 sm:px-8">
          <div className="mx-auto flex max-w-xs items-center justify-between gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex aspect-square w-full items-center justify-center rounded-full border-2 border-dashed border-[#173c36]/40 bg-white">
                  <Scissors className="h-4 w-4 text-[#173c36]" aria-hidden />
                </div>
                <span className="text-[11px] font-medium text-[#173c36]/70">
                  {n}
                </span>
              </div>
            ))}
            <div className="flex flex-1 flex-col items-center gap-1">
              <div className="flex aspect-square w-full items-center justify-center rounded-full bg-[#173c36] text-[#ece9df]">
                <Gift className="h-4 w-4" aria-hidden />
              </div>
              <span className="text-[11px] font-bold text-[#173c36]">
                Gratis
              </span>
            </div>
          </div>

          <div className="mx-auto my-6 inline-block rounded-2xl border border-[#173c36]/15 bg-white p-4 shadow-sm">
            <Image
              src={src}
              width={240}
              height={240}
              alt="Scan for at åbne FRISØR KBH Kundeklub"
              unoptimized
              className="mx-auto h-auto w-56 max-w-full"
            />
          </div>

          <p className="text-sm font-semibold text-[#173c36]">
            Scan med kameraet — ingen app kræves
          </p>
          <p className="mt-1 break-all text-xs text-[#173c36]/70">
            {url.replace(/^https?:\/\//, "")}
          </p>

          <ol className="mx-auto mt-6 max-w-md space-y-2.5 border-t border-[#173c36]/15 pt-5 text-left text-sm text-[#173c36]">
            <li className="flex gap-3">
              <span className="font-bold text-[#397675]">1.</span>
              <span>
                <strong>Opret dit kort gratis</strong> på 30 sekunder via
                QR-koden herover.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-[#397675]">2.</span>
              <span>
                <strong>Scan Ahmads QR-kode ved betaling</strong> — dit stempel
                vises med det samme på skærmen.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-[#397675]">3.</span>
              <span>
                <strong>Efter 5 betalte besøg</strong> får du din næste
                standardklipning helt gratis.
              </span>
            </li>
          </ol>
        </div>

        <div className="bg-[#173c36] px-6 py-3.5 text-xs text-[#ece9df]/90">
          <p className="font-semibold">
            5 betalte besøg = 1 gratis standardklipning
          </p>
          <p className="mt-1 text-[11px] text-[#ece9df]/75">
            Gælder klip, skæg eller begge dele · Skæg og ekstra behandlinger
            betales separat · Vesterbrogade 171, Frederiksberg
          </p>
        </div>
      </article>

      <button
        type="button"
        onClick={() => window.print()}
        className="min-h-11 w-full rounded-lg bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800 print:hidden"
      >
        Udskriv skilt til disken
      </button>

      <style>{`@media print{body *{visibility:hidden!important}#salon-loyalty-qr,#salon-loyalty-qr *{visibility:visible!important}#salon-loyalty-qr{position:absolute;left:0;top:0;width:100%;max-width:148mm;margin:0 auto;box-shadow:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}}`}</style>
    </div>
  );
}
