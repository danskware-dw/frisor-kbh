import QRCode from "qrcode";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { siteConfig } from "@/data/site";
import { requireLoyalty } from "@/lib/loyalty/config";
import { checkOrigin, errorResponse, json } from "@/lib/loyalty/http";
import {
  createStampQrToken,
  getStampQrStatus,
} from "@/lib/loyalty/qr-stamp";
import { LoyaltyError } from "@/lib/loyalty/types";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const admin = await getCurrentAdmin();
    if (!admin || admin.role !== "admin")
      throw new LoyaltyError("Log ind som administrator.", 403);
    requireLoyalty();
    const { token, tokenId, expiresAt } = createStampQrToken(admin.id);
    const origin = new URL(request.url).origin;
    const baseUrl =
      origin && !origin.startsWith("http://localhost")
        ? siteConfig.url
        : origin || siteConfig.url;
    const url = new URL("/kundeklub/besoeg", baseUrl);
    url.searchParams.set("stempel", token);
    const qrDataUrl = await QRCode.toDataURL(url.href, {
      width: 640,
      margin: 3,
      errorCorrectionLevel: "M",
      color: { dark: "#173c36", light: "#ffffff" },
    });
    return json({ tokenId, url: url.href, qrDataUrl, expiresAt });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET(request: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin || admin.role !== "admin")
      throw new LoyaltyError("Log ind som administrator.", 403);
    const tokenId = new URL(request.url).searchParams.get("id") ?? "";
    return json(await getStampQrStatus(tokenId, admin.id));
  } catch (error) {
    return errorResponse(error);
  }
}
