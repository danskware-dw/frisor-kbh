export type LoyaltySummary = {
  memberId: string;
  stampBalance: number;
  availableRewards: number;
  progress: number;
};
export type VisitInput = {
  memberId: string;
  requestId: string;
  bookingIds: string[];
  happenedAt?: string;
  kind: "paid" | "reward";
  paidConfirmed: boolean;
  haircutConfirmed?: boolean;
  rewardTreatmentId?: string;
};
export type LoyaltyRequest = {
  id: string;
  intentId: string;
  memberId: string;
  kind: "stamp" | "reward";
  status: "pending" | "approved" | "rejected" | "expired";
  submittedAt: string;
  expiresAt: string;
  visitId: string | null;
};
export type MemberRow = {
  id: string;
  customer_id: string | null;
  email: string;
  name: string;
  phone: string;
  credential_version: number;
  active: boolean;
};
export type VisitDetails = {
  separateVisitConfirmed?: boolean;
  bookingIds: string[];
  paidConfirmed: boolean;
  haircutConfirmed?: boolean;
  rewardTreatmentId?: string;
  existingVisitId?: string;
};
export type MemberListRow = {
  memberId: string;
  name: string;
  email: string;
  phone: string;
  stampBalance: number;
  availableRewards: number;
  lastVisitAt: string | null;
};
export type PendingRow = LoyaltyRequest & {
  name: string;
  email: string;
  stampBalance: number;
  availableRewards: number;
};
export type CardView = {
  name: string;
  email: string;
  summary: LoyaltySummary;
  request: LoyaltyRequest | null;
};
export class LoyaltyError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "LoyaltyError";
  }
}
