import type { Metadata } from "next";
import { siteConfig } from "../../data/site";

const shareImage = {
  url: "/og-image.jpg",
  width: 1200,
  height: 630,
  alt: `${siteConfig.businessName} – herrefrisør på Frederiksberg`,
};

/**
 * Title, description, canonical address and share preview for one public page.
 * Every page needs its own canonical: inheriting the front page's tells Google
 * that the page is only a copy of the front page.
 */
export function pageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: siteConfig.businessName,
      locale: "da_DK",
      type: "website",
      images: [shareImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [shareImage.url],
    },
  };
}
