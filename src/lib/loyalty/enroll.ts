import { z } from "zod";
import { transaction, authorizeActor } from "./database";
import { createCardLink } from "./access";
import { loyaltyEnabled, sessionSecret } from "./config";
import { sendEmail, type SendEmailOptions } from "../notifications/provider";
import { escapeHtml } from "../notifications/html";
import { siteConfig } from "../../data/site";
import { LoyaltyError } from "./types";

const memberInput = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(30).default(""),
});
type MemberInput = z.input<typeof memberInput>;

/**
 * Find or create the member for an email and return a card link for them.
 * The member is created unlinked from any customer record; bookings are
 * linked later only when the email matches exactly one customer.
 * Returns null when the club is off, `create` is false and no member exists,
 * or the member is deactivated.
 */
export async function ensureMember(
  input: MemberInput,
  { create }: { create: boolean },
): Promise<{ memberId: string; created: boolean; cardUrl: string } | null> {
  if (!loyaltyEnabled()) return null;
  sessionSecret();
  const parsed = memberInput.safeParse(input);
  if (!parsed.success)
    throw new LoyaltyError("Skriv navn og en gyldig e-mailadresse.");
  const data = parsed.data;
  return transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "loyalty-member:" + data.email,
    ]);
    let {
      rows: [member],
    } = await tx.query("SELECT id,active FROM loyalty_members WHERE email=$1", [
      data.email,
    ]);
    let created = false;
    if (!member) {
      if (!create) return null;
      ({
        rows: [member],
      } = await tx.query(
        "INSERT INTO loyalty_members (email,name,phone) VALUES ($1,$2,$3) RETURNING id,active",
        [data.email, data.name, data.phone],
      ));
      created = true;
    }
    if (!member.active) return null;
    return {
      memberId: member.id as string,
      created,
      cardUrl: await createCardLink(tx, data),
    };
  });
}

/**
 * Called after an online booking. Only existing members get a card link;
 * booking never signs anyone up. Never throws: the booking must not fail
 * because of the club.
 */
export async function cardLinkForBooking(booking: {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}): Promise<string | undefined> {
  try {
    const result = await ensureMember(
      {
        name: booking.customerName,
        email: booking.customerEmail,
        phone: booking.customerPhone,
      },
      { create: false },
    );
    return result?.cardUrl;
  } catch (error) {
    console.error("[Loyalty] Card link for booking failed:", error);
    return undefined;
  }
}

/** Ahmad adds a walk-in customer at the counter, then gives the stamp on their card. */
export async function adminCreateMember(
  input: MemberInput,
  actorId: string,
  deliver: (mail: SendEmailOptions) => Promise<void> = sendEmail,
): Promise<{ memberId: string; created: boolean }> {
  await transaction((tx) => authorizeActor(tx, actorId));
  const result = await ensureMember(input, { create: true });
  if (!result)
    throw new LoyaltyError(
      "Kundeklubben er lukket, eller kontoen er deaktiveret.",
      409,
    );
  if (result.created) {
    try {
      await deliver(
        welcomeEmail(
          String(input.name).trim(),
          String(input.email).trim().toLowerCase(),
          result.cardUrl,
        ),
      );
    } catch (error) {
      console.error("[Loyalty] Welcome email failed:", error);
    }
  }
  return { memberId: result.memberId, created: result.created };
}

function welcomeEmail(
  name: string,
  email: string,
  cardUrl: string,
): SendEmailOptions {
  const first = escapeHtml(name.split(" ")[0]);
  return {
    to: email,
    subject: `Velkommen i ${siteConfig.businessName} Kundeklub`,
    text: `Hej ${name.split(" ")[0]},\n\nVelkommen i kundeklubben. Du får ét stempel for hvert betalt besøg, og efter 5 besøg er din næste standardklipning gratis.\n\nSe dit stempelkort:\n${cardUrl}\n\nVenlig hilsen\n${siteConfig.businessName}`,
    html: `<p>Hej ${first},</p><p>Velkommen i kundeklubben. Du får ét stempel for hvert betalt besøg, og efter 5 besøg er din næste standardklipning gratis.</p><p><a href="${escapeHtml(cardUrl)}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#173c36;color:#ffffff;font-weight:700;text-decoration:none">Se dit stempelkort</a></p><p>Venlig hilsen<br>${escapeHtml(siteConfig.businessName)}</p>`,
  };
}
