import { getCurrentAdmin } from "@/lib/auth/admin";
import { listPendingRequestsForAdmin } from "@/lib/loyalty/queries";
import { json, errorResponse } from "@/lib/loyalty/http";
import { requireLoyalty } from "@/lib/loyalty/config";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin || admin.role !== "admin")
      return json({ error: "Log ind som administrator." }, 401);
    requireLoyalty();
    return json(await listPendingRequestsForAdmin(admin.id));
  } catch (error) {
    return errorResponse(error);
  }
}
