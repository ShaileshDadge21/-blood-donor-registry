"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, PauseCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface AvailabilityToggleProps {
  donorId: string;
  initialAvailable: boolean;
}

export function AvailabilityToggle({
  donorId,
  initialAvailable,
}: AvailabilityToggleProps) {
  const router = useRouter();
  const [isAvailable, setIsAvailable] = useState(initialAvailable);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleToggle() {
    const previousValue = isAvailable;
    const nextValue = !previousValue;

    setError(null);
    setIsAvailable(nextValue);
    setIsSaving(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("donors")
        .update({
          is_available: nextValue,
          updated_at: new Date().toISOString(),
        })
        .eq("id", donorId);

      if (updateError) {
        setIsAvailable(previousValue);
        setError(updateError.message || "Could not update availability.");
        setIsSaving(false);
        return;
      }

      setIsSaving(false);
      router.refresh();
    } catch {
      setIsAvailable(previousValue);
      setError("Network error while updating availability.");
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          {isSaving ? (
            <Loader2
              className="h-4 w-4 animate-spin text-slate-500"
              aria-hidden="true"
            />
          ) : isAvailable ? (
            <CheckCircle2
              className="h-4 w-4 text-emerald-600"
              aria-hidden="true"
            />
          ) : (
            <PauseCircle
              className="h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
          )}
          <div className="text-left">
            <span className="block text-xs font-semibold text-slate-900">
              {isAvailable ? "Available for Alerts" : "Alerts Paused"}
            </span>
            <span className="block text-[11px] text-slate-500">
              {isAvailable
                ? "Included in emergency matches"
                : "Excluded from new matches"}
            </span>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isAvailable}
          aria-label="Toggle emergency donor availability"
          disabled={isSaving}
          onClick={handleToggle}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
            isAvailable ? "bg-emerald-600" : "bg-slate-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
              isAvailable ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
