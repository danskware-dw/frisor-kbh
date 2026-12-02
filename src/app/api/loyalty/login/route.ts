import { requestMemberLink } from "@/lib/loyalty/access";
import { checkOrigin, errorResponse, json } from "@/lib/loyalty/http";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const body = await request.json();
    // Only Vercel's overwritten header is trusted; elsewhere share a conservative bucket.
    const ip = process.env.VERCEL
      ? (request.headers.get("x-vercel-forwarded-for") ?? "unknown")
      : "local";
    await requestMemberLink(body, ip);
    return json({
      message:
        "Tjek din e-mail. Hvis du har bedt om flere links, skal du vente lidt og bruge det nyeste.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
