"use server";

import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sendVisitEmail } from "@/lib/loyalty/notify";
import { requireAdmin } from "@/lib/auth/admin";
import { cancelBooking } from "@/lib/booking/cancel-booking";
import { BookingError } from "@/lib/booking/errors";
import { stampBooking } from "@/lib/loyalty/booking-stamp";
import { LoyaltyError } from "@/lib/loyalty/types";

export type CancelBookingState = { success: boolean; message: string };

export async function cancelBookingAction(
  _previousState: CancelBookingState,
  formData: FormData
): Promise<CancelBookingState> {
  const admin = await requireAdmin();
  if (admin.role !== "admin") {
    return { success: false, message: "Kun administratorer kan aflyse bookinger." };
  }
  if (formData.get("confirm") !== "yes") {
    return { success: false, message: "Bekræft, at du vil aflyse bookingen." };
  }

  const bookingId = formData.get("bookingId");
  let alreadyCancelled: boolean;
  try {
    ({ alreadyCancelled } = await cancelBooking(bookingId));
  } catch (error) {
    console.error("Failed to cancel booking:", error);
    return {
      success: false,
      message: error instanceof BookingError ? error.message : "Bookingen kunne ikke aflyses. Prøv igen.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${encodeURIComponent(bookingId as string)}`);
  revalidatePath("/booking");
  return {
    success: true,
    message: alreadyCancelled ? "Bookingen er allerede aflyst." : "Bookingen er aflyst. Tiden er nu ledig igen.",
  };
}

export async function completeBookingAction(bookingId: string) {
  const admin = await requireAdmin();
  if (admin.role !== "admin") throw new Error("Adgang nægtet.");
  await getDb().execute(sql`
    UPDATE bookings SET status = 'completed' WHERE id = ${bookingId} AND status = 'confirmed'
    AND date::date + time::time + duration_minutes * interval '1 minute'
      <= now() AT TIME ZONE 'Europe/Copenhagen'
  `);
  revalidatePath("/admin");
  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${encodeURIComponent(bookingId)}`);
}

export type StampBookingState = { success: boolean; message: string };

/** Complete a paid booking and give the member one stamp in the same step. */
export async function stampBookingAction(
  _previousState: StampBookingState,
  formData: FormData
): Promise<StampBookingState> {
  const admin = await requireAdmin();
  if (admin.role !== "admin") {
    return { success: false, message: "Kun administratorer kan give stempler." };
  }
  if (formData.get("paid") !== "yes") {
    return { success: false, message: "Bekræft, at kunden har betalt." };
  }
  const bookingId = String(formData.get("bookingId") ?? "");
  let result;
  try {
    result = await stampBooking(bookingId, admin.id);
  } catch (error) {
    console.error("Failed to stamp booking:", error);
    return {
      success: false,
      message: error instanceof LoyaltyError ? error.message : "Stemplet kunne ikke gives. Prøv igen.",
    };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${encodeURIComponent(bookingId)}`);
  revalidatePath("/admin/loyalty");
  const visitId = result.visitId;
  // Replays retry a failed receipt; successful receipts are not sent again.
  after(() => sendVisitEmail(visitId));
  const { stampBalance, availableRewards, progress } = result.summary;
  const balance = availableRewards > 0
    ? `Kunden har nu ${availableRewards} gratis ${availableRewards === 1 ? "klipning" : "klipninger"} klar.`
    : `Kunden har nu ${progress} af 5 stempler.`;
  if (result.alreadyStamped) {
    return { success: true, message: `Besøget har allerede fået et stempel. ${balance}` };
  }
  return {
    success: true,
    message: `Besøget er gennemført og stemplet givet (${stampBalance} i alt). ${balance}${result.closedRequest ? " Kundens anmodning er også godkendt." : ""} Kunden får en e-mail med sit stempelkort.`,
  };
}
