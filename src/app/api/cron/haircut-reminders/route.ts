import { sendDueHaircutReminders } from "@/lib/notifications/haircut-reminders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  if (!process.env.RESEND_API_KEY) return new Response(null, { status: 503 });
  const result = await sendDueHaircutReminders();
  return Response.json(result, { status: result.failed ? 503 : 200 });
}
