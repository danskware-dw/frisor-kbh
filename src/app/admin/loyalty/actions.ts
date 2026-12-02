"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { adminCreateMember } from "@/lib/loyalty/enroll";
import { LoyaltyError } from "@/lib/loyalty/types";

export type NewMemberState = { message: string };

/** Ahmad adds a walk-in at the counter; then he lands on their card to give the stamp. */
export async function createMemberAction(
  _previous: NewMemberState,
  formData: FormData,
): Promise<NewMemberState> {
  const admin = await requireAdmin();
  if (admin.role !== "admin")
    return { message: "Kun administratorer kan oprette kunder." };
  let memberId: string;
  try {
    ({ memberId } = await adminCreateMember(
      {
        name: String(formData.get("name") ?? ""),
        email: String(formData.get("email") ?? ""),
        phone: String(formData.get("phone") ?? ""),
      },
      admin.id,
    ));
  } catch (error) {
    console.error("Failed to create loyalty member:", error);
    return {
      message:
        error instanceof LoyaltyError
          ? error.message
          : "Kunden kunne ikke oprettes. Prøv igen.",
    };
  }
  revalidatePath("/admin/loyalty");
  redirect(`/admin/loyalty/${memberId}`);
}
