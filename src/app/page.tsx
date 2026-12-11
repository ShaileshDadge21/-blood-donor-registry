import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Clock,
  Droplet,
  HeartPulse,
  MapPin,
  Radio,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

const BLOOD_GROUPS = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"] as const;
const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 };

interface PublicEmergencyRequest {
  id: string;
  hospital_name: string;
  patient_blood_group: string;
  units_needed: number;
  units_fulfilled: number;
  urgency: string;
  city: string;
  lat: number | null;
  lng: number | null;
  search_radius_km: number;
  status: string;
  created_at: string;
}

function getUrgencyBadgeClass(urgency: string): string {
  switch (urgency) {
    case "CRITICAL":
      return "bg-red-100 text-red-800 ring-red-200";
    case "HIGH":
      return "bg-amber-100 text-amber-800 ring-amber-200";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-200";
  }
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffMins = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function LiveEmergencySkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading live requests">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white"
          />
        ))}
      </div>
      <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

async function LiveEmergencyFeed() {
  const supabase = await createClient();

  const { data: requests } = await supabase
    .from("public_emergency_requests")
    .select(
      "id, hospital_name, patient_blood_group, units_needed, units_fulfilled, urgency, city, lat, lng, search_radius_km, status, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(9);

  const liveRequests = (requests ?? []) as PublicEmergencyRequest[];
  const firstWithCoords = liveRequests.find(
    (r) => typeof r.lat === "number" && typeof r.lng === "number"
  );
  const supplyCenter = firstWithCoords
    ? { lat: firstWithCoords.lat as number, lng: firstWithCoords.lng as number }
    : DEFAULT_CENTER;

  const { data: supplyRows } = await supabase.rpc(
    "get_anonymized_donor_supply",
    {
      center_lat: supplyCenter.lat,
      center_lng: supplyCenter.lng,
      radius_km: 25,
    }
  );

  const supplyMap = new Map<string, number>();
  for (const row of (supplyRows ?? []) as Array<{
    blood_group: string;
    eligible_count: number;
  }>) {
    supplyMap.set(row.blood_group, Number(row.eligible_count) || 0);
  }

  return (
    <>
      {liveRequests.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-2xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <HeartPulse className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-slate-900">
            No Open Emergency Requests Right Now
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            All local hospital blood requests are currently fulfilled. Need
            urgent blood for a patient? Broadcast an alert to nearby eligible
            donors immediately.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/request-blood"
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700"
            >
              <HeartPulse className="h-4 w-4" aria-hidden="true" />
              <span>Post Emergency Request</span>
            </Link>
            <Link
              href="/register-donor"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <UserPlus className="h-4 w-4 text-red-600" aria-hidden="true" />
              <span>Join Donor Registry</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {liveRequests.map((req) => {
            const progressPercent = Math.min(
              100,
              Math.round(
                (req.units_fulfilled / Math.max(1, req.units_needed)) * 100
              )
            );

            return (
              <Link
                key={req.id}
                href={`/requests/${req.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:-translate-y-0.5 hover:border-red-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-sm font-extrabold text-white shadow-xs">
                        {req.patient_blood_group}
                      </span>
                      <div>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${getUrgencyBadgeClass(req.urgency)}`}
                        >
                          {req.urgency}
                        </span>
                        <p className="mt-1 text-xs font-medium text-slate-500">
                          Posted {formatRelativeTime(req.created_at)}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                      <MapPin
                        className="h-3.5 w-3.5 text-red-600"
                        aria-hidden="true"
                      />
                      {req.search_radius_km} km
                    </span>
                  </div>

                  <h3 className="mt-4 flex items-center justify-between gap-2 text-base font-bold text-slate-900 group-hover:text-red-700">
                    <span className="truncate">{req.hospital_name}</span>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-red-600"
                      aria-hidden="true"
                    />
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    {req.city} · Status: {req.status}
                  </p>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Fulfillment progress</span>
                    <span>
                      {req.units_fulfilled} / {req.units_needed} unit
                      {req.units_needed === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${req.units_fulfilled > 0 ? "bg-emerald-600" : "bg-red-500"
                        }`}
                      style={{ width: `${Math.max(8, progressPercent)}%` }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Anonymized Regional Donor Supply Counter */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Droplet className="h-5 w-5 text-red-600" aria-hidden="true" />
              <h3 className="text-lg font-bold text-slate-900">
                Regional Eligible Donor Supply (25 km Radius)
              </h3>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Live anonymized counts of available donors past their 90-day
              recovery cooldown.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Zero Public PII Exposed
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {BLOOD_GROUPS.map((group) => {
            const count = supplyMap.get(group) ?? 0;
            return (
              <div
                key={group}
                className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-center"
              >
                <span className="text-sm font-extrabold text-red-700">
                  {group}
                </span>
                <span className="mt-1 font-mono text-base font-bold text-slate-900">
                  {count}
                </span>
                <span className="text-[11px] text-slate-500">
                  {count === 1 ? "donor" : "donors"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-red-50/70 via-white to-transparent"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3.5 py-1 text-xs font-semibold text-red-700">
              <Radio className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
              <span>Real-Time ABO/Rh &amp; PostGIS Donor Coordination</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
              Rapid Emergency Blood Matching for Your Local Community
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Broadcast urgent hospital blood requirements to verified, eligible
              donors within your exact search radius—while protecting donor phone
              numbers and addresses until a match is accepted.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <Link
                href="/request-blood"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm shadow-red-600/20 transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 sm:w-auto"
              >
                <HeartPulse className="h-4 w-4" aria-hidden="true" />
                <span>Request Emergency Blood</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/register-donor"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-red-500/30 sm:w-auto"
              >
                <UserPlus className="h-4 w-4 text-red-600" aria-hidden="true" />
                <span>Register as Donor</span>
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
                Zero Public PII Exposure
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-red-600" aria-hidden="true" />
                90-Day Medical Cooldown Enforced
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
                Instant Email &amp; Web Push Alerts
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Live Emergency Requests Section */}
      <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-red-600" aria-hidden="true" />
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                Live Emergency Requests
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                Live
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Active hospital requests seeking compatible donors within search
              radius.
            </p>
          </div>
          <Link
            href="/request-blood"
            className="inline-flex items-center gap-1 text-sm font-semibold text-red-600 hover:text-red-700"
          >
            <span>Post urgent request</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <Suspense fallback={<LiveEmergencySkeleton />}>
          <LiveEmergencyFeed />
        </Suspense>
      </section>
    </div>
  );
}