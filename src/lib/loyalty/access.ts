import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import { getDb } from "../db/client";
import { sendEmail, type SendEmailOptions } from "../notifications/provider";
import { escapeHtml } from "../notifications/html";
import { siteConfig } from "../../data/site";
import { transaction } from "./database";
import { requireLoyalty, sessionSecret } from "./config";
import { LoyaltyError } from "./types";
export const MEMBER_COOKIE = "frisor_loyalty";
// One year: customers return every 3–6 weeks, so a shorter login forces an email round-trip at the counter.
// Revoke early by bumping loyalty_members.credential_version.
export const SESSION_SECONDS = 365 * 24 * 60 * 60;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const enrollment = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(30),
});
export function signSession(
  memberId: string,
  version: number,
  expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS,
) {
  const value = Buffer.from(
    JSON.stringify({ memberId, version, expires }),
  ).toString("base64url");
  return `${value}.${createHmac("sha256", sessionSecret()).update(value).digest("base64url")}`;
}
export async function getMemberSession(
  cookieValue: string | undefined,
): Promise<{ memberId: string } | null> {
  if (!cookieValue || cookieValue.length > 1000) return null;
  const [value, signature, ...extra] = cookieValue.split(".");
  if (!value || !signature || extra.length) return null;
  const expected = createHmac("sha256", sessionSecret()).update(value).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual))
    return null;
  let claims;
  try {
    claims = z
      .object({
        memberId: z.uuid(),
        version: z.number().int().positive(),
        expires: z.number().int().positive(),
      })
      .parse(JSON.parse(Buffer.from(value, "base64url").toString()));
  } catch {
    return null;
  }
  if (claims.expires <= Date.now() / 1000) return null;
  const { rows } = await getDb().$client.query(
    "SELECT id FROM loyalty_members WHERE id=$1 AND credential_version=$2 AND active=true",
    [claims.memberId, claims.version],
  );
  return rows.length ? { memberId: claims.memberId } : null;
}
export const CARD_LINK_DAYS = 30;
/**
 * A login link for emails the salon sends (booking confirmation, stamp
 * receipt). Unlike the 15-minute login link it can be opened again for
 * CARD_LINK_DAYS, so tapping it twice or on a second phone still works.
 * The confirm page still needs a button press, so mail scanners cannot use it.
 */
export async function createCardLink(
  tx: Pick<PoolClient, "query">,
  member: { email: string; name: string; phone: string },
  to: "kort" | "besoeg" = "kort",
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const systemHash = createHmac("sha256", sessionSecret())
    .update("system:email")
    .digest("hex");
  await tx.query(
    `INSERT INTO loyalty_access_tokens (token_hash,email,name,phone,ip_hash,expires_at,reusable) VALUES ($1,$2,$3,$4,$5,now()+interval '${CARD_LINK_DAYS} days',true)`,
    [hash(token), member.email, member.name, member.phone, systemHash],
  );
  const url = new URL("/kundeklub/bekraeft", siteConfig.url);
  url.searchParams.set("token", token);
  url.searchParams.set("to", to);
  return url.href;
}
export async function requestMemberLink(
  input: { name: string; email: string; phone: string },
  ipKey: string,
  deliver: (mail: SendEmailOptions) => Promise<void> = sendEmail,
): Promise<void> {
  requireLoyalty();
  sessionSecret();
  const parsed = enrollment.safeParse(input);
  if (!parsed.success)
    throw new LoyaltyError("Skriv dit navn og en gyldig e-mailadresse.");
  const data = parsed.data;
  const token = randomBytes(32).toString("base64url");
  const ipHash = createHmac("sha256", sessionSecret())
    .update(ipKey.slice(0, 200))
    .digest("hex");
  const allowed = await transaction(async (tx) => {
    // Consistent lock order serializes limits across concurrent instances.
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "loyalty-ip:" + ipHash,
    ]);
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "loyalty-email:" + data.email,
    ]);
    await tx.query(
      "DELETE FROM loyalty_access_tokens WHERE expires_at<now()-interval '1 day'",
    );
    const {
      rows: [counts],
    } = await tx.query(
      "SELECT count(*) FILTER(WHERE email=$1 AND created_at>now()-interval '15 minutes')::int AS email_count,count(*) FILTER(WHERE ip_hash=$2 AND created_at>now()-interval '1 hour')::int AS ip_count FROM loyalty_access_tokens WHERE created_at>now()-interval '1 hour' AND NOT reusable",
      [data.email, ipHash],
    );
    if (counts.email_count >= 3 || counts.ip_count >= 20) return false;
    await tx.query(
      "INSERT INTO loyalty_access_tokens (token_hash,email,name,phone,ip_hash,expires_at) VALUES ($1,$2,$3,$4,$5,now()+interval '15 minutes')",
      [hash(token), data.email, data.name, data.phone, ipHash],
    );
    return true;
  });
  if (!allowed) return;
  const url = new URL("/kundeklub/bekraeft", siteConfig.url);
  url.searchParams.set("token", token);
  await deliver({
    to: data.email,
    subject: "Dit login til FRISØR KBH Kundeklub",
    text: `Log ind og se dit stempelkort:\n${url.href}\n\nLinket gælder i 15 minutter. Har du ikke bedt om linket, kan du ignorere denne e-mail.`,
    html: `<p>Log ind og se dit stempelkort hos FRISØR KBH.</p><p><a href="${escapeHtml(url.href)}">Log ind i kundeklubben</a></p><p>Linket gælder i 15 minutter. Har du ikke bedt om linket, kan du ignorere denne e-mail.</p>`,
    idempotencyKey: `loyalty-login/${hash(token)}`,
  });
}
export async function consumeMemberLink(
  token: string,
): Promise<{ memberId: string; cookieValue: string }> {
  requireLoyalty();
  sessionSecret();
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new LoyaltyError(
      "Linket er ugyldigt eller udløbet. Bed om et nyt login-link.",
      400,
    );
  return transaction(async (tx) => {
    const {
      rows: [t],
    } = await tx.query(
      "SELECT * FROM loyalty_access_tokens WHERE token_hash=$1 AND (used_at IS NULL OR reusable) AND expires_at>now() FOR UPDATE",
      [hash(token)],
    );
    if (!t)
      throw new LoyaltyError(
        "Linket er ugyldigt eller udløbet. Bed om et nyt login-link.",
        400,
      );
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "loyalty-member:" + t.email,
    ]);
    let {
      rows: [member],
    } = await tx.query(
      "SELECT id,active,credential_version FROM loyalty_members WHERE email=$1",
      [t.email],
    );
    if (!member) {
      const { rows: customers } = await tx.query(
        "SELECT id FROM customers WHERE lower(trim(email))=$1",
        [t.email],
      );
      if (customers.length > 1)
        throw new LoyaltyError(
          "Kontakt Ahmad, så vi kan forbinde din konto med den rigtige kunde.",
          409,
        );
      const {
        rows: [created],
      } = await tx.query(
        "INSERT INTO loyalty_members (customer_id,email,name,phone) VALUES ($1,$2,$3,$4) RETURNING id,active,credential_version",
        [customers[0]?.id ?? null, t.email, t.name, t.phone],
      );
      member = created;
    }
    if (!member.active)
      throw new LoyaltyError("Kontoen er ikke aktiv. Kontakt Ahmad.", 403);
    await tx.query(
      "UPDATE loyalty_access_tokens SET used_at=COALESCE(used_at,now()) WHERE id=$1",
      [t.id],
    );
    return {
      memberId: member.id,
      cookieValue: signSession(member.id, member.credential_version),
    };
  });
}
