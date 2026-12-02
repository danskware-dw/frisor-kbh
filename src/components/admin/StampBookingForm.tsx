"use client";

import { useActionState } from "react";
import { stampBookingAction } from "@/app/admin/bookings/actions";

type Props = {
  bookingId: string;
  /** Rewards the member already has, so Ahmad can redeem instead of stamping. */
  availableRewards: number;
  memberHref: string;
};

export function StampBookingForm({
  bookingId,
  availableRewards,
  memberHref,
}: Props) {
  const [state, formAction, pending] = useActionState(stampBookingAction, {
    success: false,
    message: "",
  });

  if (state.success) {
    return (
      <p
        role="status"
        className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
      >
        {state.message}
      </p>
    );
  }

  return (
    <form
      action={formAction}
      className="mb-4 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4"
      aria-busy={pending}
    >
      <input type="hidden" name="bookingId" value={bookingId} />
      <p className="text-sm font-semibold text-gray-900">
        Kunden er medlem af kundeklubben
      </p>
      {availableRewards > 0 && (
        <p className="text-sm text-amber-900">
          Kunden har en gratis klipning klar. Skal den bruges i dag, så{" "}
          <a href={memberHref} className="font-semibold underline">
            åbn kundekortet
          </a>{" "}
          i stedet.
        </p>
      )}
      <button
        type="submit"
        name="paid"
        value="yes"
        disabled={pending}
        className="min-h-11 w-full cursor-pointer rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
      >
        {pending ? "Gemmer…" : "Betalt · gennemfør og giv stempel"}
      </button>
      {state.message && (
        <a
          href={memberHref}
          className="block min-h-11 text-sm font-semibold text-emerald-900 underline"
        >
          Åbn kundekort og saml behandlinger
        </a>
      )}
      {state.message && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}
