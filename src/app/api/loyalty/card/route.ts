import { memberFromRequest, json, errorResponse } from "@/lib/loyalty/http";
import { getCard } from "@/lib/loyalty/queries";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const member = await memberFromRequest(request);
    return json(await getCard(member.memberId));
  } catch (error) {
    return errorResponse(error);
  }
}
