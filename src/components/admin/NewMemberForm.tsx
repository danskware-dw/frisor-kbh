"use client";

import { useActionState, useState } from "react";
import { UserPlus } from "lucide-react";
import { createMemberAction } from "@/app/admin/loyalty/actions";

const input =
  "min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900";

/** Walk-in without the club yet: name, phone and email, then straight to their card. */
export function NewMemberForm() {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(createMemberAction, {
    message: "",
  });
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
      >
        <UserPlus className="h-4 w-4" aria-hidden />
        Ny kunde i klubben
      </button>
    );
  return (
    <form
      action={formAction}
      aria-busy={pending}
      className="w-full space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5"
    >
      <h2 className="text-lg font-semibold normal-case text-gray-900">
        Ny kunde i klubben
      </h2>
      <p className="text-sm text-gray-600">
        Kunden får en velkomstmail med sit stempelkort. Bagefter kan du give
        stemplet med det samme.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm text-gray-700">
          Navn
          <input
            name="name"
            required
            maxLength={100}
            autoComplete="off"
            className={input}
          />
        </label>
        <label className="grid gap-1 text-sm text-gray-700">
          Telefon
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            maxLength={30}
            autoComplete="off"
            className={input}
          />
        </label>
        <label className="grid gap-1 text-sm text-gray-700">
          E-mail
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            className={input}
          />
        </label>
      </div>
      {state.message && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          disabled={pending}
          className="min-h-11 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          {pending ? "Opretter…" : "Opret og åbn kundekort"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-11 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800"
        >
          Annuller
        </button>
      </div>
    </form>
  );
}
