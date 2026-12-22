import Link from "next/link";
import { openingHours, siteConfig } from "@/data/site";
import { Container } from "@/components/ui/Container";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { ServiceItem } from "@/types/site";

const linkClass =
  "text-[var(--color-brand-light)] underline underline-offset-4 hover:text-white transition-colors";

/** Common questions. Prices and hours come from the same data as the rest of the page. */
export function Faq({ services }: { services: ServiceItem[] }) {
  const { address, postalCode, city, phone, bookingUrl, directionsUrl } = siteConfig.contact;
  const haircut = services.find((service) => service.name.trim().toLowerCase() === "herreklip");
  // Only mentions what is on the price list right now, with the lowest price.
  const alsoFor = [
    { start: "børneklip", label: "børneklip" },
    { start: "dameklip", label: "dameklip" },
    { start: "pensionist", label: "klipning til pensionister" },
  ].flatMap(({ start, label }) => {
    const matches = services.filter((service) => service.name.toLowerCase().startsWith(start) && service.price);
    if (matches.length === 0) return [];
    const lowest = Math.min(...matches.map((service) => service.price as number));
    return `${label} (${matches.length > 1 ? "fra " : ""}${lowest} kr.)`;
  });
  const weekday = openingHours.find((day) => day.schemaDay === "Monday");
  const saturday = openingHours.find((day) => day.schemaDay === "Saturday");

  const questions = [
    {
      question: "Kan jeg blive klippet uden at bestille tid?",
      answer: (
        <>
          Ja, du kan komme forbi som drop-in, når der er plads. Vil du være sikker på en tid, kan du{" "}
          <Link href={bookingUrl} className={linkClass}>booke online</Link> eller ringe på{" "}
          <a href={`tel:${phone.replace(/\s/g, "")}`} className={`${linkClass} whitespace-nowrap`}>{phone}</a>.
        </>
      ),
    },
    haircut && {
      question: "Hvad koster en herreklip?",
      answer: (
        <>
          En herreklip koster {haircut.priceDisplay} og tager cirka {haircut.durationMinutes} minutter. Se alle{" "}
          <a href="#services" className={linkClass}>priser og behandlinger</a>.
        </>
      ),
    },
    alsoFor.length > 0 && {
      question: "Klipper I andre end mænd?",
      answer: (
        <>
          Ja, vi tilbyder også {new Intl.ListFormat("da", { type: "conjunction" }).format(alsoFor)}.
        </>
      ),
    },
    {
      question: "Hvor ligger salonen?",
      answer: (
        <>
          Du finder os på {address}, {postalCode} {city}, tæt på Vesterbro.{" "}
          <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>Få rutevejledning</a>.
        </>
      ),
    },
    {
      question: "Hvornår har I åbent?",
      answer: (
        <>
          Mandag til fredag kl. {weekday?.hours} og lørdag kl. {saturday?.hours}. Søndag har vi lukket.
        </>
      ),
    },
  ].filter((item) => !!item);

  return (
    <section id="faq" className="bg-[var(--color-surface)] py-20 md:py-28">
      <Container>
        <div className="mx-auto max-w-3xl">
          <ScrollReveal>
            <SectionHeading subtitle="Godt at vide" title="Ofte stillede spørgsmål" centered />
          </ScrollReveal>
          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {questions.map(({ question, answer }) => (
              <div key={question} className="py-6">
                <h3 className="font-heading text-lg normal-case tracking-normal text-white">{question}</h3>
                <p className="mt-2 leading-relaxed text-[var(--color-text-muted)]">{answer}</p>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
