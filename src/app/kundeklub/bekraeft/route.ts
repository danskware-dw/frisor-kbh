import {
  consumeMemberLink,
  MEMBER_COOKIE,
  SESSION_SECONDS,
} from "@/lib/loyalty/access";
import { checkOrigin, privateHeaders } from "@/lib/loyalty/http";
import { escapeHtml } from "@/lib/notifications/html";
import { LoyaltyError } from "@/lib/loyalty/types";
function page(content: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Log ind · FRISØR KBH</title></head><body style="background:#0b0d0d;color:#f0f2f2;font:18px/1.6 system-ui"><main style="max-width:30rem;margin:12vh auto;padding:24px"><p>FRISØR KBH · KUNDEKLUB</p>${content}</main></body></html>`,
    {
      status,
      headers: {
        ...privateHeaders,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  );
}
export function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    return page(
      '<h1>Linket er ugyldigt</h1><a href="/kundeklub" style="color:#55a09d">Bed om et nyt login-link</a>',
      400,
    );
  return page(
    '<h1>Dit stempelkort venter</h1><p>Tryk på knappen for at se dine stempler.</p><form method="post"><button style="background:#55a09d;color:#0b0d0d;border:0;border-radius:8px;padding:14px 24px;font:inherit;cursor:pointer">Se mit stempelkort</button></form>',
  );
}
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const result = await consumeMemberLink(token);
    return new Response(null, {
      status: 303,
      headers: {
        ...privateHeaders,
        Location:
          new URL(request.url).searchParams.get("to") === "kort"
            ? "/kundeklub/kort"
            : "/kundeklub/besoeg",
        "Set-Cookie": `${MEMBER_COOKIE}=${result.cookieValue}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
      },
    });
  } catch (error) {
    const status = error instanceof LoyaltyError ? error.status : 500;
    return page(
      `<h1>Linket kunne ikke bruges</h1><p>${escapeHtml(error instanceof LoyaltyError ? error.message : "Prøv igen om lidt.")}</p><a href="/kundeklub" style="color:#55a09d">Bed om et nyt login-link</a>`,
      status,
    );
  }
}
