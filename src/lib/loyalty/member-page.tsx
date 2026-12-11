import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMemberSession, MEMBER_COOKIE } from "./access";
import { getCard } from "./queries";
import { loyaltyEnabled } from "./config";
import { LoyaltyCard } from "@/components/loyalty/LoyaltyCard";
export async function MemberCardPage({
  canRequest = false,
  stampToken,
}: {
  canRequest?: boolean;
  stampToken?: string;
}) {
  if (!loyaltyEnabled())
    return (
      <div className="mx-auto max-w-xl">
        <h1 className="text-3xl normal-case">
          Kundeklubben holder en kort pause
        </h1>
        <p className="mt-4 text-text-muted">
          Dine stempler er gemt. Prøv igen senere, eller tal med Ahmad.
        </p>
      </div>
    );
  const session = await getMemberSession(
    (await cookies()).get(MEMBER_COOKIE)?.value,
  );
  if (!session)
    redirect(stampToken ? "/kundeklub?stempel=1" : "/kundeklub");
  const card = await getCard(session.memberId);
  return (
    <>
      <div className="mx-auto mb-8 max-w-xl">
        <p className="mb-3 text-xs uppercase tracking-[.18em] text-brand-light">
          Kundeklub
        </p>
        <h1 className="text-3xl normal-case sm:text-4xl">
          Dit næste besøg tæller.
        </h1>
      </div>
      <LoyaltyCard
        initial={JSON.parse(JSON.stringify(card))}
        canRequest={canRequest}
        stampToken={stampToken}
      />
    </>
  );
}
