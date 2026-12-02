"use client";
import { useState } from "react";
export function JoinForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/loyalty/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          phone: form.get("phone") ?? "",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage(data.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Prøv igen om lidt.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label
          htmlFor="loyalty-name"
          className="mb-2 block text-sm font-medium"
        >
          Dit navn
        </label>
        <input
          id="loyalty-name"
          name="name"
          autoComplete="name"
          required
          maxLength={100}
          className="loyalty-input"
          placeholder="Fornavn og efternavn"
        />
      </div>
      <div>
        <label
          htmlFor="loyalty-email"
          className="mb-2 block text-sm font-medium"
        >
          Din e-mail
        </label>
        <input
          id="loyalty-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          className="loyalty-input"
          placeholder="dig@eksempel.dk"
        />
        <p className="mt-2 text-sm text-text-muted">
          Brug samme e-mail hver gang. Så følger dine stempler med.
        </p>
      </div>
      <div>
        <label
          htmlFor="loyalty-phone"
          className="mb-2 block text-sm font-medium"
        >
          Telefon{" "}
          <span className="font-normal text-text-muted">(valgfrit)</span>
        </label>
        <input
          id="loyalty-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          className="loyalty-input"
        />
      </div>
      <button disabled={busy} className="loyalty-button w-full">
        {busy ? "Sender link…" : "Send mig et login-link"}
      </button>
      {message && (
        <p
          role="status"
          className="rounded-lg border border-brand-light/40 bg-brand-dark/30 p-4 text-sm leading-relaxed"
        >
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <p className="text-xs leading-relaxed text-text-muted">
        Både nye og eksisterende medlemmer logger ind med et e-mail-link. Du
        behøver ikke en adgangskode.{" "}
        <a href="/privatlivspolitik" className="underline underline-offset-4">
          Sådan bruger vi dine oplysninger
        </a>
        .
      </p>
    </form>
  );
}
