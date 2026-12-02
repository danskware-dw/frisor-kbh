import { siteConfig } from "../../data/site";
import { getMemberSession, MEMBER_COOKIE } from "./access";
import { requireLoyalty } from "./config";
import { LoyaltyError } from "./types";
export const privateHeaders = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "strict-origin",
};
export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== new URL(siteConfig.url).origin)
    throw new LoyaltyError("Genindlæs siden og prøv igen.", 403);
}
export async function memberFromRequest(request: Request) {
  requireLoyalty();
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(MEMBER_COOKIE + "="))
    ?.slice(MEMBER_COOKIE.length + 1);
  const member = await getMemberSession(cookie);
  if (!member) throw new LoyaltyError("Log ind for at se dit kort.", 401);
  return member;
}
export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: privateHeaders });
}
export function errorResponse(error: unknown) {
  if (error instanceof LoyaltyError)
    return json({ error: error.message }, error.status);
  console.error(
    "[Loyalty] Request failed",
    error instanceof Error ? error.name : "Unknown error",
  );
  return json({ error: "Det lykkedes ikke. Prøv igen om lidt." }, 500);
}
