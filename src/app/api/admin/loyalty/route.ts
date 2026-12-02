import { z } from "zod";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sendVisitEmail } from "@/lib/loyalty/notify";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { recordVisit, voidVisit, attachBookings } from "@/lib/loyalty/ledger";
import { resolveVisitRequest } from "@/lib/loyalty/requests";
import { requireLoyalty, rewardTreatmentId } from "@/lib/loyalty/config";
import { json, errorResponse, checkOrigin } from "@/lib/loyalty/http";
import { LoyaltyError } from "@/lib/loyalty/types";
const bookingIds = z
  .array(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/))
  .max(20)
  .default([]);
const action = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("resolve"),
    requestId: z.uuid(),
    decision: z.enum(["approve", "reject"]),
    bookingIds,
    paidConfirmed: z.boolean().default(false),
    haircutConfirmed: z.boolean().default(false),
    existingVisitId: z.uuid().optional(),
    separateVisitConfirmed: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("record"),
    memberId: z.uuid(),
    requestId: z.uuid(),
    kind: z.enum(["paid", "reward"]),
    bookingIds,
    paidConfirmed: z.boolean(),
    haircutConfirmed: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("void"),
    visitId: z.uuid(),
    reason: z.string().trim().min(1).max(500),
  }),
  z.object({ action: z.literal("attach"), visitId: z.uuid(), bookingIds }),
]);
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const admin = await getCurrentAdmin();
    if (!admin || admin.role !== "admin")
      throw new LoyaltyError("Log ind som administrator.", 403);
    requireLoyalty();
    const parsed = action.safeParse(await request.json());
    if (!parsed.success) throw new LoyaltyError("Oplysningerne er ugyldige.");
    const input = parsed.data;
    let emailVisitId: string | null = null;
    if (input.action === "resolve") {
      const resolved = await resolveVisitRequest(
        input.requestId,
        input.decision,
        admin.id,
        {
          bookingIds: input.bookingIds,
          paidConfirmed: input.paidConfirmed,
          haircutConfirmed: input.haircutConfirmed,
          existingVisitId: input.existingVisitId,
          separateVisitConfirmed: input.separateVisitConfirmed,
          rewardTreatmentId: process.env.LOYALTY_REWARD_TREATMENT_ID,
        },
      );
      // A request linked to an already-recorded visit has had its email already.
      if (input.decision === "approve" && !input.existingVisitId)
        emailVisitId = resolved.visitId;
    }
    if (input.action === "record") {
      const recorded = await recordVisit(
        {
          ...input,
          rewardTreatmentId:
            input.kind === "reward" ? rewardTreatmentId() : undefined,
        },
        admin.id,
      );
      emailVisitId = recorded.visitId; // Receipt service skips successful sends and safely retries failures.
    }
    if (emailVisitId) {
      const visitId = emailVisitId;
      after(() => sendVisitEmail(visitId));
    }
    if (input.action === "void")
      await voidVisit(input.visitId, input.reason, admin.id);
    if (input.action === "attach")
      await attachBookings(input.visitId, input.bookingIds, admin.id);
    for (const path of [
      "/admin",
      "/admin/loyalty",
      "/admin/bookings",
      "/booking",
    ])
      revalidatePath(path);
    revalidatePath("/admin/loyalty/[id]", "page");
    revalidatePath("/admin/bookings/[id]", "page");
    return json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
