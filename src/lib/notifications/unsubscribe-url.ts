import { siteConfig } from "@/data/site";

export function unsubscribeUrl(token: string) {
  const url = new URL("/afmeld-klipning", siteConfig.url);
  url.searchParams.set("token", token);
  return url.href;
}
