import { LoyaltyError } from "./types";
export const loyaltyEnabled = () => process.env.LOYALTY_ENABLED === "true";
export function requireLoyalty() {
  if (!loyaltyEnabled())
    throw new LoyaltyError(
      "Kundeklubben er midlertidigt lukket. Dine stempler er gemt.",
      503,
    );
}
export function rewardTreatmentId() {
  const id = process.env.LOYALTY_REWARD_TREATMENT_ID;
  if (!id)
    throw new LoyaltyError(
      "Belønningen er ikke konfigureret. Kontakt salonen.",
      503,
    );
  return id;
}
export function sessionSecret() {
  const secret = process.env.LOYALTY_SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new LoyaltyError(
      "Kundeklubben er ikke klar endnu. Prøv senere.",
      503,
    );
  return secret;
}
