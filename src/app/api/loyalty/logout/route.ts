import { MEMBER_COOKIE } from "@/lib/loyalty/access";
import { checkOrigin, errorResponse, privateHeaders } from "@/lib/loyalty/http";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    return new Response(null, {
      status: 303,
      headers: {
        ...privateHeaders,
        Location: "/kundeklub",
        "Set-Cookie": `${MEMBER_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
