import Link from "next/link";
import QRCode from "qrcode";
import { requireAdmin } from "@/lib/auth/admin";
import { siteConfig } from "@/data/site";
import { loyaltyEnabled } from "@/lib/loyalty/config";
import { LiveStampQr } from "@/components/admin/LiveStampQr";
import { PrintLoyaltyQr } from "@/components/admin/PrintLoyaltyQr";

export default async function Page() {
  const admin = await requireAdmin();
  if (admin.role !== "admin" || !loyaltyEnabled())
    return <p>Kundeklubben er ikke tilgængelig.</p>;
  const url = new URL("/kundeklub/besoeg", siteConfig.url).href;
  const src = await QRCode.toDataURL(url, {
    width: 640,
    margin: 3,
    errorCorrectionLevel: "M",
    color: { dark: "#173c36", light: "#ffffff" },
  });
  return (
    <div className="mx-auto max-w-xl space-y-8">
      <Link
        href="/admin/loyalty"
        className="inline-block text-sm text-emerald-700 underline print:hidden"
      >
        Tilbage til kundeklubben
      </Link>
      <LiveStampQr />
      <PrintLoyaltyQr src={src} url={url} />
    </div>
  );
}
