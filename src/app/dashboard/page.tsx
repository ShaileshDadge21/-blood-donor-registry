import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarCheck,
  Clock,
  Droplet,
  Edit3,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DONATION_COOLDOWN_DAYS, getDonationEligibility } from "@/lib/blood";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { LogDonationForm } from "@/components/LogDonationForm";
import { PushOptIn } from "@/components/PushOptIn";
import {
  DonorAlertsList,
  type DonorAlertItem,
} from "@/components/DonorAlertsList";

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading donor dashboard">
      <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-7" />
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-5" />
      </div>
    </div>
  );
}

interface JoinedRequestRecord {
  id: string;
  hospital_name: string;
  city: string;
  patient_blood_group: string;
  units_needed: number;
  units_fulfilled: number;
  urgency: string;
  status: string;
  requester_name: string;
  contact_phone: string;
}

async function DashboardContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const { data: donor } = await supabase
    .from("donors")
    .select(
      "id, full_name, blood_group, phone, email, city, last_donation_date, is_available, push_subscription"
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!donor) {
    redirect("/register-donor");
  }

  const { data: recentLogs } = await supabase
    .from("donation_logs")
    .select("id, donated_at, verified_by_hospital")
    .eq("donor_id", user.id)
    .order("donated_at", { ascending: false })
    .limit(5);

  const adminSupabase = createAdminClient();
  const { data: rawNotifications } = await adminSupabase
    .from("request_notifications")
    .select(
      `
      request_id,
      donor_response,
      distance_km,
      sent_at,
      emergency_requests (
        id,
        hospital_name,
        city,
        patient_blood_group,
        units_needed,
        units_fulfilled,
        urgency,
        status,
        requester_name,
        contact_phone
      )
    `
    )
    .eq("donor_id", user.id)
    .order("sent_at", { ascending: false })
    .limit(20);

  const alertsByRequestId = new Map<string, DonorAlertItem>();
  for (const row of rawNotifications ?? []) {
    const reqData = Array.isArray(row.emergency_requests)
      ? (row.emergency_requests[0] as JoinedRequestRecord | undefined)
      : (row.emergency_requests as JoinedRequestRecord | null);

    if (!reqData) continue;

    const existing = alertsByRequestId.get(row.request_id);
    const parsedDistance =
      typeof row.distance_km === "number"
        ? row.distance_km
        : row.distance_km !== null
          ? Number(row.distance_km)
          : null;

    if (!existing) {
      alertsByRequestId.set(row.request_id, {
        requestId: row.request_id,
        hospitalName: reqData.hospital_name,
        city: reqData.city,
        patientBloodGroup: reqData.patient_blood_group,
        unitsNeeded: reqData.units_needed,
        unitsFulfilled: reqData.units_fulfilled,
        urgency: reqData.urgency,
        requestStatus: reqData.status,
        distanceKm: Number.isFinite(parsedDistance) ? parsedDistance : null,
        donorResponse: row.donor_response,
        sentAt: row.sent_at,
        requesterName: reqData.requester_name,
        contactPhone: reqData.contact_phone,
      });
    } else if (
      existing.donorResponse === "PENDING" &&
      row.donor_response !== "PENDING"
    ) {
      existing.donorResponse = row.donor_response;
    }
  }

  const alerts = Array.from(alertsByRequestId.values());

  const eligibility = getDonationEligibility(donor.last_donation_date);
  const completedDays = eligibility.isEligible
    ? DONATION_COOLDOWN_DAYS
    : Math.max(0, DONATION_COOLDOWN_DAYS - eligibility.daysRemaining);
  const progressPercent = Math.round(
    (completedDays / DONATION_COOLDOWN_DAYS) * 100
  );

  return (
    <div className="space-y-6">
      {/* Donor Summary & Availability Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-red-600 text-white shadow-sm shadow-red-600/20">
              <span className="text-xl font-extrabold leading-none">
                {donor.blood_group}
              </span>
              <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-red-100">
                Blood
              </span>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                  {donor.full_name}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  <MapPin className="h-3 w-3 text-red-600" aria-hidden="true" />
                  {donor.city}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{donor.email}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  href="/register-donor"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Edit Profile &amp; Location</span>
                </Link>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  Phone &amp; GPS hidden publicly
                </span>
              </div>
            </div>
          </div>

          <AvailabilityToggle
            donorId={donor.id}
            initialAvailable={donor.is_available}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 90-Day Eligibility Countdown & Donation Logging */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${eligibility.isEligible
                  ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200"
                  : "bg-amber-50 text-amber-600 ring-1 ring-amber-200"
                  }`}
              >
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  90-Day Medical Eligibility
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Minimum 90-day recovery period enforced between whole-blood
                  donations.
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${eligibility.isEligible
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-amber-50 text-amber-800 ring-amber-200"
                }`}
            >
              <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {eligibility.isEligible
                ? "Eligible Now"
                : `${eligibility.daysRemaining} day${eligibility.daysRemaining === 1 ? "" : "s"} remaining`}
            </span>
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Cooldown Progress</span>
              <span>
                {completedDays} / {DONATION_COOLDOWN_DAYS} days
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all ${eligibility.isEligible ? "bg-emerald-600" : "bg-amber-500"
                  }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-2">
              <div>
                <span className="text-slate-500">Last donation: </span>
                <span className="font-semibold text-slate-900">
                  {donor.last_donation_date ?? "None recorded"}
                </span>
              </div>
              <div className="sm:text-right">
                <span className="text-slate-500">Next eligible date: </span>
                <span className="font-semibold text-slate-900">
                  {eligibility.isEligible
                    ? "Eligible today"
                    : eligibility.nextEligibleDate}
                </span>
              </div>
            </div>
          </div>

          <LogDonationForm />

          {recentLogs && recentLogs.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recent Donation History
              </h3>
              <ul className="mt-2.5 divide-y divide-slate-100">
                {recentLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                      <Droplet
                        className="h-3.5 w-3.5 text-red-600"
                        aria-hidden="true"
                      />
                      {log.donated_at}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${log.verified_by_hospital
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                        }`}
                    >
                      {log.verified_by_hospital
                        ? "Hospital Verified"
                        : "Self-Logged"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Web Push Opt-In & Live Nearby Emergency Alerts */}
        <div className="space-y-6 lg:col-span-5">
          <PushOptIn initialSubscribed={Boolean(donor.push_subscription)} />

          <DonorAlertsList
            initialAlerts={alerts}
            donorBloodGroup={donor.blood_group}
          />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Donor Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your alert availability, 90-day medical cooldown, and browser
          push notifications.
        </p>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}