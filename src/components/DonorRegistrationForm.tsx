"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Droplet,
  Loader2,
  MapPinned,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { z } from "zod";
import {
  BLOOD_GROUPS,
  getDonationEligibility,
  getLocalIsoDate,
  type BloodGroup,
} from "@/lib/blood";
import { donorProfileSchema } from "@/lib/validations/donor";
import { LocationPicker } from "@/components/LocationPicker";

export interface DonorRegistrationInitialData {
  fullName: string;
  bloodGroup: BloodGroup | "";
  phone: string;
  email: string;
  city: string;
  lat: number | null;
  lng: number | null;
  lastDonationDate: string;
  isAvailable: boolean;
  hasExistingProfile: boolean;
}

export function DonorRegistrationForm({
  initialData,
}: {
  initialData: DonorRegistrationInitialData;
}) {
  const router = useRouter();
  const maxDate = getLocalIsoDate();

  const [fullName, setFullName] = useState(initialData.fullName);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | "">(
    initialData.bloodGroup
  );
  const [phone, setPhone] = useState(initialData.phone);
  const [city, setCity] = useState(initialData.city);
  const [lat, setLat] = useState<number | null>(initialData.lat);
  const [lng, setLng] = useState<number | null>(initialData.lng);
  const [lastDonationDate, setLastDonationDate] = useState(
    initialData.lastDonationDate
  );
  const [isAvailable, setIsAvailable] = useState(initialData.isAvailable);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const eligibilityPreview = lastDonationDate
    ? getDonationEligibility(lastDonationDate)
    : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = donorProfileSchema.safeParse({
      full_name: fullName,
      blood_group: bloodGroup || undefined,
      phone,
      city,
      lat: lat ?? undefined,
      lng: lng ?? undefined,
      last_donation_date: lastDonationDate || null,
      is_available: isAvailable,
    });

    if (!parsed.success) {
      const flattened = z.flattenError(parsed.error).fieldErrors;
      const nextErrors: Record<string, string> = {};
      for (const [key, messages] of Object.entries(flattened)) {
        if (messages && messages.length > 0) {
          nextErrors[key] = messages[0];
        }
      }
      if (nextErrors.lat || nextErrors.lng) {
        nextErrors.location = nextErrors.lat || nextErrors.lng;
      }
      setFieldErrors(nextErrors);
      setFormError("Please fix the highlighted fields before saving.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/donor/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json()) as {
        error?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!response.ok) {
        if (payload.fieldErrors) {
          const serverFieldErrors: Record<string, string> = {};
          for (const [key, messages] of Object.entries(payload.fieldErrors)) {
            if (messages && messages.length > 0) {
              serverFieldErrors[key] = messages[0];
            }
          }
          if (serverFieldErrors.lat || serverFieldErrors.lng) {
            serverFieldErrors.location =
              serverFieldErrors.lat || serverFieldErrors.lng;
          }
          setFieldErrors(serverFieldErrors);
        }
        setFormError(payload.error || "Unable to save your donor profile.");
        setIsSubmitting(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setFormError("Network error while saving profile. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
            aria-hidden="true"
          />
          <span>{formError}</span>
        </div>
      )}

      {/* Personal & Contact Info */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Donor Details
            </h2>
            <p className="text-xs text-slate-500">
              Signed in as <span className="font-medium text-slate-700">{initialData.email}</span>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Private Profile
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="full_name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Full name
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="full_name"
                name="full_name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Ananya Sharma"
                aria-invalid={Boolean(fieldErrors.full_name)}
                aria-describedby={fieldErrors.full_name ? "full-name-error" : undefined}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.full_name && (
              <p id="full-name-error" className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.full_name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="phone"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Mobile / Emergency phone
            </label>
            <div className="relative">
              <Phone
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? "phone-error" : "phone-hint"}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.phone ? (
              <p id="phone-error" className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.phone}
              </p>
            ) : (
              <p id="phone-hint" className="mt-1.5 text-xs text-slate-500">
                Hidden publicly; unlocked only when you accept a match.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="city"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              City / Area
            </label>
            <div className="relative">
              <MapPinned
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="city"
                name="city"
                type="text"
                autoComplete="address-level2"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                aria-invalid={Boolean(fieldErrors.city)}
                aria-describedby={fieldErrors.city ? "city-error" : undefined}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.city && (
              <p id="city-error" className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.city}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Blood Group & Medical Eligibility */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <fieldset>
          <legend className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Droplet className="h-5 w-5 text-red-600" aria-hidden="true" />
            <span>Blood Group (ABO / Rh)</span>
          </legend>
          <p className="mt-1 text-xs text-slate-500">
            Used by our RBC compatibility engine to alert you for compatible
            hospital requests.
          </p>

          <div className="mt-4 grid grid-cols-4 gap-2.5 sm:grid-cols-8">
            {BLOOD_GROUPS.map((group) => {
              const selected = bloodGroup === group;
              return (
                <label
                  key={group}
                  className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-3 text-sm font-bold transition focus-within:ring-2 focus-within:ring-red-500/30 ${
                    selected
                      ? "border-red-600 bg-red-600 text-white shadow-xs"
                      : "border-slate-200 bg-slate-50 text-slate-800 hover:border-red-300 hover:bg-red-50/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="blood_group"
                    value={group}
                    checked={selected}
                    onChange={() => setBloodGroup(group)}
                    className="sr-only"
                  />
                  <span>{group}</span>
                </label>
              );
            })}
          </div>
          {fieldErrors.blood_group && (
            <p className="mt-2 text-xs font-medium text-red-600">
              {fieldErrors.blood_group}
            </p>
          )}
        </fieldset>

        <div className="mt-6 grid grid-cols-1 gap-5 border-t border-slate-100 pt-6 sm:grid-cols-2">
          <div>
            <label
              htmlFor="last_donation_date"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Last blood donation date{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <div className="relative">
              <Calendar
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="last_donation_date"
                name="last_donation_date"
                type="date"
                max={maxDate}
                value={lastDonationDate}
                onChange={(e) => setLastDonationDate(e.target.value)}
                aria-invalid={Boolean(fieldErrors.last_donation_date)}
                aria-describedby={
                  fieldErrors.last_donation_date
                    ? "last-donation-error"
                    : "last-donation-hint"
                }
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.last_donation_date ? (
              <p
                id="last-donation-error"
                className="mt-1.5 text-xs font-medium text-red-600"
              >
                {fieldErrors.last_donation_date}
              </p>
            ) : eligibilityPreview ? (
              <p
                id="last-donation-hint"
                className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium ${
                  eligibilityPreview.isEligible
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {eligibilityPreview.isEligible
                  ? "Eligible now (90-day cooldown completed)."
                  : `${eligibilityPreview.daysRemaining} day(s) remaining in 90-day cooldown (next eligible: ${eligibilityPreview.nextEligibleDate}).`}
              </p>
            ) : (
              <p id="last-donation-hint" className="mt-1.5 text-xs text-slate-500">
                Leave blank if you have never donated or donated over 90 days ago.
              </p>
            )}
          </div>

          <div className="flex flex-col justify-center">
            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-slate-300">
              <div>
                <span className="block text-sm font-semibold text-slate-900">
                  Available for Emergency Alerts
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Pause anytime from your dashboard when traveling or unavailable.
                </span>
              </div>
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 text-red-600 accent-red-600 focus:ring-red-500"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Interactive PostGIS Location Picker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">
          Approximate Location Pin
        </h2>
        <p className="mt-1 mb-4 text-xs text-slate-500">
          Required for calculating accurate distance to nearby hospitals.
        </p>

        <LocationPicker
          lat={lat}
          lng={lng}
          hasError={Boolean(fieldErrors.location)}
          onChange={(nextLat, nextLng) => {
            setLat(nextLat);
            setLng(nextLng);
            setFieldErrors((prev) => {
              if (!prev.location && !prev.lat && !prev.lng) return prev;
              const copy = { ...prev };
              delete copy.location;
              delete copy.lat;
              delete copy.lng;
              return copy;
            });
          }}
        />

        {fieldErrors.location && (
          <p className="mt-2 text-xs font-medium text-red-600">
            {fieldErrors.location}
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse items-center justify-end gap-3 sm:flex-row">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Saving Donor Profile...</span>
            </>
          ) : (
            <span>
              {initialData.hasExistingProfile
                ? "Update Donor Profile"
                : "Complete Donor Registration"}
            </span>
          )}
        </button>
      </div>
    </form>
  );
}
