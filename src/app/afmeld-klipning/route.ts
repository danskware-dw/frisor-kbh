import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

function page(content: string, status = 200) {
  return new Response(`<!doctype html><html lang="da"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Klippepåmindelser · FRISØR KBH</title>
    <main style="max-width:32rem;margin:12vh auto;padding:1rem;font:1.1rem/1.6 system-ui">
    <h1>FRISØR KBH</h1>${content}</main></html>`, {
    status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" },
  });
}

function tokenFrom(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token) ? token : null;
}

export function GET(request: Request) {
  if (!tokenFrom(request)) return page("Linket er ugyldigt.", 400);
  return page('<p>Vil du afmelde dine klippepåmindelser? Dine bookinger er stadig gyldige.</p><form method="post"><button>Afmeld klippepåmindelser</button></form>');
}

export async function POST(request: Request) {
  const token = tokenFrom(request);
  if (!token) return page("Linket er ugyldigt.", 400);
  const result = await getDb().execute(sql`
    UPDATE haircut_reminders SET revoked_at = coalesce(revoked_at, now())
    WHERE email = (SELECT email FROM haircut_reminders WHERE token = ${token}::uuid)
  `);
  return result.rowCount ? page("Dine klippepåmindelser er afmeldt.") : page("Linket er ugyldigt.", 404);
}
