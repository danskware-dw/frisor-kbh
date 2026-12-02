import { getDb } from "../db/client";
import { transaction, validId } from "./database";
import { createCardLink } from "./access";
import { getSummary } from "./queries";
import { sendEmail, type SendEmailOptions } from "../notifications/provider";
import { escapeHtml } from "../notifications/html";
import { siteConfig } from "../../data/site";

/** Build the "thank you for your visit" email that follows every stamp or redeemed reward. */
export function visitEmail(input: {
  name: string;
  email: string;
  kind: "paid" | "reward";
  stampBalance: number;
  availableRewards: number;
  progress: number;
  cardUrl: string;
  visitId: string;
}): SendEmailOptions {
  const first = input.name.split(" ")[0];
  const bookUrl = new URL("/booking", siteConfig.url).href;
  const ready = input.availableRewards > 0;
  let subject: string;
  let headline: string;
  let body: string;
  if (input.kind === "reward") {
    subject = "Tak for besøget – din gratis klipning er brugt";
    headline = "Nyd din nye klipning!";
    body = ready
      ? `Du har stadig ${input.availableRewards} gratis ${input.availableRewards === 1 ? "klipning" : "klipninger"} klar.`
      : `Dit nye kort er startet: ${input.progress} af 5 stempler.`;
  } else if (ready) {
    subject = "Din gratis klipning er klar ✂️";
    headline = "Din gratis klipning er klar!";
    body =
      "Du har samlet 5 stempler. Din næste standardklipning er gratis – sig det bare til Ahmad, eller vælg den når du booker.";
  } else {
    const left = 5 - input.progress;
    subject = `Tak for besøget – du har ${input.progress} af 5 stempler`;
    headline = `Tak for besøget, ${first}!`;
    body = `Du har nu ${input.progress} af 5 stempler. ${left === 1 ? "Kun ét besøg mere" : `${left} besøg mere`}, så er din næste klipning gratis.`;
  }
  const dots = Array.from({ length: 5 }, (_, i) =>
    i < (ready ? 5 : input.progress) ? "●" : "○",
  ).join(" ");
  return {
    to: input.email,
    subject,
    idempotencyKey: `loyalty-visit/${input.visitId}`,
    text: `Hej ${first},\n\n${headline}\n${body}\n\n${dots}\n\nSe dit stempelkort: ${input.cardUrl}\nBook din næste tid: ${bookUrl}\n\nVenlig hilsen\n${siteConfig.businessName}`,
    html: `<!DOCTYPE html><html lang="da"><body style="margin:0;background:#f4f1ec;font-family:Arial,sans-serif;color:#173c36"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ece9df;border:1px solid #647e68;border-radius:16px;overflow:hidden"><tr><td style="padding:24px 28px;border-bottom:1px solid #d5d1c5;font-size:13px;font-weight:700;letter-spacing:2px">${escapeHtml(siteConfig.businessName)} · KUNDEKLUB</td></tr><tr><td style="padding:28px"><h1 style="margin:0 0 12px;font-size:24px">${escapeHtml(headline)}</h1><p style="margin:0 0 20px;font-size:15px;line-height:1.6">${escapeHtml(body)}</p><p style="margin:0 0 24px;font-size:28px;letter-spacing:6px" aria-label="${ready ? 5 : input.progress} af 5 stempler">${dots}</p><a href="${escapeHtml(input.cardUrl)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 18px;border-radius:8px;background:#173c36;color:#ffffff;font-weight:700;text-decoration:none">Se dit stempelkort</a><a href="${escapeHtml(bookUrl)}" style="display:inline-block;padding:11px 17px;border-radius:8px;border:1px solid #173c36;color:#173c36;font-weight:700;text-decoration:none">Book næste tid</a></td></tr><tr><td style="padding:14px 28px;background:#173c36;color:#ece9df;font-size:12px">5 betalte besøg = 1 gratis standardklipning. Du får denne e-mail, fordi du er med i kundeklubben.</td></tr></table></td></tr></table></body></html>`,
  };
}

/**
 * Email the member after a stamp or reward was recorded. Safe to call more
 * than once for the same visit: the provider deduplicates on the visit ID.
 * Never throws; a failed email must not undo or block the stamp.
 */
export async function sendVisitEmail(
  visitId: string,
  deliver: (mail: SendEmailOptions) => Promise<void> = sendEmail,
): Promise<boolean> {
  try {
    validId(visitId);
    const {
      rows: [v],
    } = await getDb().$client.query(
      "SELECT v.kind,v.voided_at,m.id AS member_id,m.name,m.email,m.phone,m.active FROM loyalty_visits v JOIN loyalty_members m ON m.id=v.member_id WHERE v.id=$1",
      [visitId],
    );
    if (!v || v.voided_at || !v.active) return false;
    const summary = await getSummary(v.member_id);
    const cardUrl = await transaction((tx) => createCardLink(tx, v));
    await deliver(visitEmail({ ...v, ...summary, cardUrl, visitId }));
    return true;
  } catch (error) {
    console.error(`[Loyalty] Visit email failed for ${visitId}:`, error);
    return false;
  }
}
