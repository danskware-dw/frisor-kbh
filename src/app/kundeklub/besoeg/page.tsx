import { MemberCardPage } from "@/lib/loyalty/member-page";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ stempel?: string }>;
}) {
  const params = await searchParams;
  const stampToken =
    typeof params.stempel === "string" && params.stempel.length > 0
      ? params.stempel
      : undefined;
  return <MemberCardPage canRequest stampToken={stampToken} />;
}
