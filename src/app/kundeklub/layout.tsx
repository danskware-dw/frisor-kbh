import { loyaltyEnabled } from "@/lib/loyalty/config";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import "./loyalty.css";
export const metadata: Metadata = {
  ...pageMetadata({
    title: "Kundeklub · FRISØR KBH",
    description: "Saml ét stempel ved hvert betalt besøg hos FRISØR KBH. Efter fem besøg er din næste standardklipning gratis.",
    path: "/kundeklub",
  }),
  robots: { index: false, follow: false },
  referrer: "strict-origin",
};
export const dynamic = "force-dynamic";
export default function LoyaltyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Header showLoyalty={loyaltyEnabled()} />
      <main
        id="main-content"
        className="mx-auto min-h-[75vh] max-w-6xl px-5 pb-20 pt-36 sm:px-8 sm:pt-44"
      >
        {children}
      </main>
      <Footer />
    </>
  );
}
