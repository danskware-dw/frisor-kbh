import { z } from "zod";
import {
  memberFromRequest,
  checkOrigin,
  json,
  errorResponse,
} from "@/lib/loyalty/http";
import { submitVisitRequest } from "@/lib/loyalty/requests";
import { LoyaltyError } from "@/lib/loyalty/types";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const member = await memberFromRequest(request);
    const body = z
      .object({ kind: z.enum(["stamp", "reward"]), intentId: z.uuid(), expectedMemberId: z.uuid() })
      .strict()
      .safeParse(await request.json());
    if (!body.success) throw new LoyaltyError("Anmodningen er ugyldig.");
    if(body.data.expectedMemberId!==member.memberId)throw new LoyaltyError('Kontoen er ændret. Opdater kortet før du sender en anmodning.',409);
    return json(await submitVisitRequest(member.memberId, body.data.kind, body.data.intentId));
  } catch (error) {
    return errorResponse(error);
  }
}
