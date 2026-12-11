import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import {
  checkOrigin,
  errorResponse,
  json,
  memberFromRequest,
} from "@/lib/loyalty/http";
import { sendVisitEmail } from "@/lib/loyalty/notify";
import { claimStampQrToken } from "@/lib/loyalty/qr-stamp";
import { LoyaltyError } from "@/lib/loyalty/types";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const member = await memberFromRequest(request);
    const body = z
      .object({ token: z.string().min(10).max(1000) })
      .strict()
      .safeParse(await request.json());
    if (!body.success)
      throw new LoyaltyError("QR-koden er ugyldig. Bed Ahmad om en ny.", 400);
    const result = await claimStampQrToken(body.data.token, member.memberId);
    if (!result.alreadyClaimed) {
      const visitId = result.visitId;
      after(() => sendVisitEmail(visitId));
      for (const path of ["/admin", "/admin/loyalty"]) revalidatePath(path);
      revalidatePath("/admin/loyalty/[id]", "page");
    }
    return json({
      stamped: true,
      alreadyClaimed: result.alreadyClaimed,
      summary: result.summary,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
