"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarPlus, CheckCircle2, Loader2 } from "lucide-react";
import { getLocalIsoDate } from "@/lib/blood";
import { logDonationSchema } from "@/lib/validations/donor";

export function LogDonationForm() {
  const router = useRouter();
  const today = getLocalIsoDate();

  const [donatedAt, setDonatedAt] = useState(today);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const parsed = logDonationSchema.safeParse({ donated_at: donatedAt });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message || "Please enter a valid donation date."
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/donor/log-donation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json()) as {
        error?: string;
        last_donation_date?: string;
      };

      if (!response.ok) {
        setError(payload.error || "Could not record donation.");
        setIsSubmitting(false);
        return;
      }

      setSuccessMessage(
        `Donation recorded for ${parsed.data.donated_at}. Your 90-day cooldown has been updated.`
      );
      setIsSubmitting(false);
      router.refresh();
    } catch {
      setError("Network error while logging donation.");
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label
            htmlFor="donated_at"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Log a recent blood donation
          </label>
          <input
            id="donated_at"
            name="donated_at"
            type="date"
            max={today}
            required
            value={donatedAt}
            onChange={(e) => setDonatedAt(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Logging...</span>
            </>
          ) : (
            <>
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Log a Donation</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-red-600"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      {successMessage && (
        <p
          role="status"
          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </p>
      )}
    </form>
  );
}
