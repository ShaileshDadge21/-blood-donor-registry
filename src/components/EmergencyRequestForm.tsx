"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  Droplet,
  HeartPulse,
  Loader2,
  MapPinned,
  Phone,
  Radar,
  ShieldCheck,
  Siren,
  User,
} from "lucide-react";
import { z } from "zod";
import {
  BLOOD_GROUPS,
  URGENCY_LEVELS,
  getCompatibleDonorGroups,
  type BloodGroup,
  type UrgencyLevel,
} from "@/lib/blood";
import { createEmergencyRequestSchema } from "@/lib/validations/request";
import { LocationPickerDynamic } from "@/components/LocationPicker";

const RADIUS_OPTIONS = [5, 10, 15, 25, 50, 100] as const;

const URGENCY_META: Record<
  UrgencyLevel,
  { label: string; hint: string; activeClass: string }
> = {
  CRITICAL: {
    label: "Critical",
    hint: "Immediate life-threatening need",
    activeClass: "border-red-600 bg-red-600 text-white",
  },
  HIGH: {
    label: "High",
    hint: "Urgent surgery or trauma",
    activeClass: "border-amber-600 bg-amber-600 text-white",
  },
  STANDARD: {
    label: "Standard",
    hint: "Scheduled within 24–48 hrs",
    activeClass: "border-slate-800 bg-slate-800 text-white",
  },
};

export function EmergencyRequestForm() {
  const router = useRouter();

  const [requesterName, setRequesterName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [patientBloodGroup, setPatientBloodGroup] = useState<BloodGroup | "">(
    ""
  );
  const [unitsNeeded, setUnitsNeeded] = useState(1);
  const [urgency, setUrgency] = useState<UrgencyLevel>("HIGH");
  const [hospitalName, setHospitalName] = useState("");
  const [city, setCity] = useState("");
  const [searchRadiusKm, setSearchRadiusKm] = useState<number>(15);
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const compatibleDonors = patientBloodGroup
    ? getCompatibleDonorGroups(patientBloodGroup)
    : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = createEmergencyRequestSchema.safeParse({
      requester_name: requesterName,
      hospital_name: hospitalName,
      patient_blood_group: patientBloodGroup || undefined,
      units_needed: Number(unitsNeeded),
      urgency,
      contact_phone: contactPhone,
      city,
      lat: lat ?? undefined,
      lng: lng ?? undefined,
      search_radius_km: Number(searchRadiusKm),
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
      setFormError("Please complete all highlighted emergency request fields.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const result = (await response.json()) as {
        requestId?: string;
        matchedCount?: number;
        pushSentCount?: number;
        emailSentCount?: number;
        error?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!response.ok || !result.requestId) {
        if (result.fieldErrors) {
          const serverErrors: Record<string, string> = {};
          for (const [key, messages] of Object.entries(result.fieldErrors)) {
            if (messages && messages.length > 0) {
              serverErrors[key] = messages[0];
            }
          }
          if (serverErrors.lat || serverErrors.lng) {
            serverErrors.location = serverErrors.lat || serverErrors.lng;
          }
          setFieldErrors(serverErrors);
        }
        setFormError(
          result.error || "Unable to broadcast emergency blood request."
        );
        setIsSubmitting(false);
        return;
      }

      const params = new URLSearchParams({
        matched: String(result.matchedCount ?? 0),
        push: String(result.pushSentCount ?? 0),
        email: String(result.emailSentCount ?? 0),
      });

      router.push(`/requests/${result.requestId}?${params.toString()}`);
      router.refresh();
    } catch {
      setFormError(
        "Network error while submitting request. Please try again immediately."
      );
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

      {/* Patient Blood Group & Urgency */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Droplet className="h-5 w-5 text-red-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Patient Blood Requirement
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200">
            <Siren className="h-3.5 w-3.5" aria-hidden="true" />
            Instant Radius Dispatch
          </span>
        </div>

        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-slate-700">
            Patient Blood Group Needed
          </legend>
          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
            {BLOOD_GROUPS.map((group) => {
              const selected = patientBloodGroup === group;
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
                    name="patient_blood_group"
                    value={group}
                    checked={selected}
                    onChange={() => setPatientBloodGroup(group)}
                    className="sr-only"
                  />
                  <span>{group}</span>
                </label>
              );
            })}
          </div>
          {fieldErrors.patient_blood_group && (
            <p className="mt-2 text-xs font-medium text-red-600">
              {fieldErrors.patient_blood_group}
            </p>
          )}
          {compatibleDonors && (
            <p className="mt-2.5 text-xs text-slate-600">
              Compatible RBC donor groups that will be alerted:{" "}
              <span className="font-semibold text-red-700">
                {compatibleDonors.join(", ")}
              </span>
            </p>
          )}
        </fieldset>

        <div className="mt-6 grid grid-cols-1 gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="units_needed"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Units needed (1–20)
            </label>
            <input
              id="units_needed"
              name="units_needed"
              type="number"
              min={1}
              max={20}
              required
              value={unitsNeeded}
              onChange={(e) => setUnitsNeeded(Number(e.target.value) || 1)}
              aria-invalid={Boolean(fieldErrors.units_needed)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            />
            {fieldErrors.units_needed && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.units_needed}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="search_radius_km"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Search radius (PostGIS distance)
            </label>
            <div className="relative">
              <Radar
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="search_radius_km"
                name="search_radius_km"
                value={searchRadiusKm}
                onChange={(e) => setSearchRadiusKm(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              >
                {RADIUS_OPTIONS.map((km) => (
                  <option key={km} value={km}>
                    Within {km} km{km === 15 ? " (Recommended)" : ""}
                  </option>
                ))}
              </select>
            </div>
            {fieldErrors.search_radius_km && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.search_radius_km}
              </p>
            )}
          </div>
        </div>

        <fieldset className="mt-6 border-t border-slate-100 pt-5">
          <legend className="mb-2 block text-sm font-medium text-slate-700">
            Triage Urgency Level
          </legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {URGENCY_LEVELS.map((level) => {
              const meta = URGENCY_META[level];
              const selected = urgency === level;
              return (
                <label
                  key={level}
                  className={`flex cursor-pointer flex-col rounded-xl border p-3.5 transition focus-within:ring-2 focus-within:ring-red-500/30 ${
                    selected
                      ? meta.activeClass
                      : "border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="urgency"
                    value={level}
                    checked={selected}
                    onChange={() => setUrgency(level)}
                    className="sr-only"
                  />
                  <span className="text-sm font-bold">{meta.label}</span>
                  <span
                    className={`mt-0.5 text-xs ${
                      selected ? "text-white/90" : "text-slate-500"
                    }`}
                  >
                    {meta.hint}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      {/* Hospital & Contact Details */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Hospital &amp; Requester Contact
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Phone unlocked only after donor acceptance
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="requester_name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Requester / Coordinator name
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="requester_name"
                name="requester_name"
                type="text"
                required
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="Dr. Vikram Rao / Family Coordinator"
                aria-invalid={Boolean(fieldErrors.requester_name)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.requester_name && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.requester_name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="contact_phone"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Emergency contact phone
            </label>
            <div className="relative">
              <Phone
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="contact_phone"
                name="contact_phone"
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 00112"
                aria-invalid={Boolean(fieldErrors.contact_phone)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.contact_phone && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.contact_phone}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="hospital_name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Hospital / Blood Bank name
            </label>
            <div className="relative">
              <Building2
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="hospital_name"
                name="hospital_name"
                type="text"
                required
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                placeholder="St. Jude Medical Center — ICU Ward 3"
                aria-invalid={Boolean(fieldErrors.hospital_name)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.hospital_name && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.hospital_name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="city"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              City / Locality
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
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                aria-invalid={Boolean(fieldErrors.city)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20 aria-[invalid=true]:border-red-500"
              />
            </div>
            {fieldErrors.city && (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {fieldErrors.city}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Hospital Location Pin */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">
          Hospital Pin Location
        </h2>
        <p className="mt-1 mb-4 text-xs text-slate-500">
          Drop the marker at the hospital or blood bank so PostGIS calculates
          exact distances to nearby donors.
        </p>

        <LocationPickerDynamic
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
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm shadow-red-600/20 transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Matching &amp; Alerting Nearby Donors...</span>
            </>
          ) : (
            <>
              <HeartPulse className="h-4 w-4" aria-hidden="true" />
              <span>Broadcast Emergency Request</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
