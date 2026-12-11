import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Scissors, Gift } from "lucide-react";
import { getMemberSession, MEMBER_COOKIE } from "@/lib/loyalty/access";
import { loyaltyEnabled } from "@/lib/loyalty/config";
import { JoinForm } from "@/components/loyalty/JoinForm";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ stempel?: string }>;
}) {
  const params = await searchParams;
  const fromStampQr = params.stempel === "1";
  if (!loyaltyEnabled())
    return (
      <div className="mx-auto max-w-xl">
        <p className="text-sm text-brand-light">FRISØR KBH · Kundeklub</p>
        <h1 className="mt-4 text-4xl normal-case">Vi gør dit kort klar.</h1>
        <p className="mt-5 text-text-muted">
          Kundeklubben er ikke åben lige nu. Har du allerede stempler, er de
          gemt. Tal med Ahmad ved dit næste besøg.
        </p>
        <a href="/booking" className="loyalty-button mt-8">
          Book en tid
        </a>
      </div>
    );
  if (await getMemberSession((await cookies()).get(MEMBER_COOKIE)?.value))
    redirect("/kundeklub/kort");
  return (
    <div className="grid items-start gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
      <section>
        <p className="mb-5 text-xs font-semibold uppercase tracking-[.2em] text-brand-light">
          FRISØR KBH · Kundeklub
        </p>
        <h1 className="max-w-lg text-5xl leading-[1.08] normal-case sm:text-6xl">
          Fem besøg.
          <br />
          <span className="text-brand-light">En klipning på os.</span>
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-text-muted">
          Din faste frisør. Lidt ekstra at glæde sig til. Saml ét stempel ved
          hvert betalt besøg, uanset om du får klippet håret, ordnet skægget
          eller begge dele.
        </p>
        <p className="sr-only">
          Fem betalte besøg giver et stempel hver. Derefter er din næste
          standardklipning gratis.
        </p>
        <div className="my-8 flex max-w-md gap-2 sm:gap-3" aria-hidden>
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="flex flex-1 flex-col items-center gap-2">
              <div className="flex aspect-square w-full items-center justify-center rounded-full border border-dashed border-brand-light/50">
                <Scissors className="h-5 w-5 text-brand-light" />
              </div>
              <span className="text-xs text-text-muted">{n}</span>
            </div>
          ))}
          <div className="flex flex-1 flex-col items-center gap-2">
            <div className="flex aspect-square w-full items-center justify-center rounded-full bg-brand-light shadow-[0_0_24px_rgba(85,160,157,0.35)]">
              <Gift className="h-6 w-6 text-background" />
            </div>
            <span className="text-xs font-semibold text-brand-light">
              Gratis
            </span>
          </div>
        </div>
        <div className="flex max-w-md gap-3 border-t border-border pt-6">
          <Gift className="h-6 w-6 shrink-0 text-brand-light" />
          <p className="text-sm leading-relaxed text-text-muted">
            Efter 5 betalte besøg får du en gratis standardklipning. Skæg og
            andre ekstra behandlinger betales separat. Besøg med en gratis
            klipning giver ikke et nyt stempel.
          </p>
        </div>
        <ol className="mt-8 space-y-3 text-sm text-text-muted">
          <li>
            <span className="mr-3 text-brand-light">01</span>Log ind én gang og
            få dit personlige kort.
          </li>
          <li>
            <span className="mr-3 text-brand-light">02</span>Scan Ahmads QR-kode
            ved betaling i salonen.
          </li>
          <li>
            <span className="mr-3 text-brand-light">03</span>Dit stempel vises
            med det samme på skærmen.
          </li>
        </ol>
      </section>
      <section className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        {fromStampQr && (
          <p className="mb-5 rounded-xl border border-brand-light/40 bg-brand/20 p-4 text-sm leading-relaxed text-text">
            Log ind eller opret dig én gang herunder — derefter scanner du bare
            Ahmads QR-kode, så vises dit stempel med det samme.
          </p>
        )}
        <h2 className="mb-2 text-2xl normal-case">Dit kort starter her</h2>
        <p className="mb-7 text-sm leading-relaxed text-text-muted">
          Opret dig eller log ind. Vi sender et sikkert link til din e-mail.
        </p>
        <JoinForm />
      </section>
    </div>
  );
}
