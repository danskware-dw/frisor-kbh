import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { TrackingTags } from "@/components/analytics/TrackingTags";
import { GoogleAds } from "@/components/analytics/GoogleAds";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { CookieConsent } from "@/components/consent/CookieConsent";
import { siteConfig } from "@/data/site";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-heading",
});

// ---------------------------------------------------------------------------
// Metadata shared by all pages
// ---------------------------------------------------------------------------
export const metadata: Metadata = {
  title: siteConfig.seo.defaultTitle,
  description: siteConfig.seo.defaultDescription,
  authors: [{ name: "DanskWare" }],
  creator: "DanskWare",
  generator: "DanskWare",
  metadataBase: new URL(siteConfig.url || "http://localhost:3000"),
  // Lets Google show large photos. Private pages set their own noindex.
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  // No canonical here: each public page sets its own with pageMetadata().
};

export const viewport: Viewport = {
  themeColor: "#0b0d0d",
  colorScheme: "dark",
};

// ---------------------------------------------------------------------------
// Root Layout
// ---------------------------------------------------------------------------
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="da"
      className={`${inter.variable} ${playfairDisplay.variable} scroll-smooth`}
      suppressHydrationWarning
    >
      <body className="antialiased bg-[var(--color-background)] text-[var(--color-text)]">
        {/* REC-04: Skip-to-content link for keyboard / screen reader accessibility */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[200] focus:bg-[var(--color-brand)] focus:text-white focus:px-5 focus:py-3 focus:rounded-lg focus:font-medium focus:text-sm focus:shadow-lg focus:outline-none"
        >
          Spring til indhold
        </a>
        {children}
        <CookieConsent />
        <GoogleAds />
        <Suspense fallback={null}>
          <TrackingTags />
        </Suspense>
      </body>
    </html>
  );
}
