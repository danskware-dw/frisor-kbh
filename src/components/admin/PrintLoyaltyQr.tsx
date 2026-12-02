"use client";
import Image from "next/image";
export function PrintLoyaltyQr({ src, url }: { src: string; url: string }) {
  return (
    <>
      <article
        id="salon-loyalty-qr"
        className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-900"
      >
        <p className="text-sm font-bold tracking-widest text-emerald-900">
          FRISØR KBH
        </p>
        <h1 className="mt-6 text-4xl normal-case">Dit besøg tæller.</h1>
        <p className="mx-auto mt-4 max-w-sm text-gray-600">
          Scan, log ind og anmod om dit stempel. Ahmad godkender dit betalte
          besøg.
        </p>
        <Image
          src={src}
          width={320}
          height={320}
          alt="Scan for at åbne kundeklubben og anmode om et stempel"
          unoptimized
          className="mx-auto my-6 h-auto w-full max-w-80"
        />
        <p className="break-all text-sm text-gray-600">
          {url.replace(/^https?:\/\//, "")}
        </p>
        <p className="mt-6 border-t border-gray-200 pt-5 font-semibold text-emerald-900">
          5 betalte besøg. 1 gratis standardklipning.
        </p>
        <p className="mt-2 text-xs text-gray-500">
          Skæg og ekstra behandlinger betales separat.
        </p>
      </article>
      <button
        onClick={() => window.print()}
        className="min-h-11 w-full rounded-lg bg-emerald-700 px-4 py-3 font-semibold text-white print:hidden"
      >
        Udskriv QR-koden
      </button>
      <style>{`@media print{body *{visibility:hidden!important}#salon-loyalty-qr,#salon-loyalty-qr *{visibility:visible!important}#salon-loyalty-qr{position:absolute;left:0;top:0;width:100%;border:0;box-shadow:none}}`}</style>
    </>
  );
}
