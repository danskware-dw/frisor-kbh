import { openingHours, siteConfig } from "../../data/site";
import type { ServiceItem } from "../../types/site";

/** Business details for Google (schema.org). Shown on the front page only. */
export function buildBusinessJsonLd(services: ServiceItem[] = []) {
  const { url, contact, social } = siteConfig;
  const priced = services.filter((service) => service.price !== null && service.price > 0);
  const prices = priced.map((service) => service.price as number);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const sameAs = [social.instagram, social.facebook].filter((link) => link?.startsWith("http"));

  return {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    "@id": `${url}/#salon`,
    name: siteConfig.businessName,
    description: siteConfig.seo.defaultDescription,
    url,
    image: [`${url}/og-image.jpg`, `${url}/images/salon-workstation.webp`],
    logo: `${url}/brand/logo.png`,
    telephone: contact.phone,
    email: contact.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: contact.address,
      postalCode: contact.postalCode,
      addressLocality: contact.city,
      addressCountry: "DK",
    },
    // The front door of Vesterbrogade 171 (OpenStreetMap).
    geo: { "@type": "GeoCoordinates", latitude: 55.670402, longitude: 12.535452 },
    hasMap: contact.directionsUrl,
    currenciesAccepted: "DKK",
    openingHoursSpecification: openingHours
      .filter((day) => !day.isClosed && day.openTime && day.closeTime)
      .map((day) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: `https://schema.org/${day.schemaDay}`,
        opens: day.openTime,
        closes: day.closeTime,
      })),
    potentialAction: {
      "@type": "ReserveAction",
      name: "Book tid",
      target: `${url}${contact.bookingUrl}`,
    },
    ...(prices.length > 0 && {
      priceRange: lowest === highest ? `${lowest} kr.` : `${lowest}–${highest} kr.`,
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Behandlinger",
        itemListElement: priced.map((service) => ({
          "@type": "Offer",
          price: service.price,
          priceCurrency: "DKK",
          itemOffered: {
            "@type": "Service",
            name: service.name,
            ...(service.description && { description: service.description }),
          },
        })),
      },
    }),
    ...(sameAs.length > 0 && { sameAs }),
  };
}

/** Escapes "<" so text from the admin can never close the script tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
