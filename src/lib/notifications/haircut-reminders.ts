import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { siteConfig } from "@/data/site";
import { sendEmail } from "./provider";
import { escapeHtml } from "./html";
import { unsubscribeUrl } from "./unsubscribe-url";

const salonNow = sql`(now() AT TIME ZONE 'Europe/Copenhagen')`;

// A short catch-up window covers a missed daily run. Stop after a newer
// completed haircut, even when the newer booking has no reminder consent.
const eligible = sql`
  FROM haircut_reminders r JOIN bookings b ON b.id = r.booking_id
  JOIN customers c ON c.id = b.customer_id AND lower(trim(c.email)) = r.email
  WHERE r.revoked_at IS NULL AND r.sent_at IS NULL AND b.status = 'completed'
    AND b.date::date BETWEEN ${salonNow}::date - 34 AND ${salonNow}::date - 28
    AND (r.first_attempt_at IS NULL OR r.first_attempt_at > now() - interval '23 hours')
    AND NOT EXISTS (
      SELECT 1 FROM bookings other JOIN customers oc ON oc.id = other.customer_id
      WHERE lower(trim(oc.email)) = r.email AND (
        (other.status IN ('confirmed','pending') AND other.date::date + other.time::time >= ${salonNow})
        OR (other.status = 'completed' AND (other.date, other.time, other.id) > (b.date, b.time, b.id)
            AND EXISTS (SELECT 1 FROM treatments t WHERE t.id = other.treatment_id AND t.category_id = 'klip'))
      )
    )
`;

export async function sendDueHaircutReminders() {
  const db = getDb();
  const candidates = await db.execute<{ id: string; email: string }>(sql`
    SELECT b.id, r.email ${eligible} ORDER BY b.date, b.time, b.id
  `);
  let sent = 0;
  let failed = 0;
  for (const { id, email } of candidates.rows) {
    try {
      // Persist the retry horizon before contacting the provider, including
      // when delivery succeeds but the database acknowledgement is interrupted.
      await db.execute(sql`UPDATE haircut_reminders SET first_attempt_at = now()
        WHERE booking_id = ${id} AND first_attempt_at IS NULL AND revoked_at IS NULL`);
      const delivered = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"customer:" + email}))`);
        const { rows: [row] } = await tx.execute<{ token: string; name: string }>(sql`
          SELECT r.token, c.name ${eligible} AND b.id = ${id} FOR UPDATE OF r
        `);
        if (!row) return false;

        const greeting = `Hej ${row.name.trim().split(/\s+/)[0]}`;
        const body = "Tak for sidst! Det er cirka fire uger siden, du var forbi til en klipning. Hvis håret trænger igen, er du velkommen til at booke en ny tid.";
        const booking = new URL(siteConfig.contact.bookingUrl, siteConfig.url).href;
        const unsubscribe = unsubscribeUrl(row.token);
        await sendEmail({
          to: email, subject: "Tid til en ny klipning?", idempotencyKey: `haircut-reminder/${id}`,
          text: `${greeting}\n\n${body}\n\nBook en ny tid: ${booking}\n\nJeg glæder mig til at se dig igen!\nHilsen Ahmad, FRISØR KBH\n\nAfmeld klippepåmindelser: ${unsubscribe}`,
          html: `<p>${escapeHtml(greeting)}</p><p>${body}</p><p><a href="${escapeHtml(booking)}">Book en ny tid</a></p>
            <p>Jeg glæder mig til at se dig igen!<br>Hilsen Ahmad, FRISØR KBH</p>
            <p><a href="${escapeHtml(unsubscribe)}">Afmeld klippepåmindelser</a></p>`,
        });
        await tx.execute(sql`UPDATE haircut_reminders SET sent_at = now() WHERE booking_id = ${id}`);
        return true;
      });
      if (delivered) sent++;
    } catch (error) {
      console.error("Haircut reminder failed for booking", id, error);
      failed++;
    }
  }
  return { sent, failed };
}
