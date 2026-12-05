import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  Clock,
  Droplet,
  HeartPulse,
  MapPin,
  Radio,
  ShieldCheck,
  UserPlus,
} from "lucide-react";

const BLOOD_GROUPS = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"] as const;

const PLACEHOLDER_REQUEST_SLOTS = [
  {
    id: "slot-1",
    bloodGroup: "O-",
    urgency: "CRITICAL",
    urgencyStyle: "bg-red-100 text-red-800 ring-red-200",
    hospital: "City General Trauma Center",
    radiusKm: 15,
    unitsLabel: "0 / 2 units",
  },
  {
    id: "slot-2",
    bloodGroup: "A+",
    urgency: "HIGH",
    urgencyStyle: "bg-amber-100 text-amber-800 ring-amber-200",
    hospital: "Regional Surgical Care Wing",
    radiusKm: 20,
    unitsLabel: "1 / 3 units",
  },
  {
    id: "slot-3",
    bloodGroup: "B-",
    urgency: "STANDARD",
    urgencyStyle: "bg-slate-100 text-slate-700 ring-slate-200",
    hospital: "Community Hematology Clinic",
    radiusKm: 25,
    unitsLabel: "0 / 1 unit",
  },
] as const;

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

      {/* Phase 6 Live Data Placeholder Section */}
      <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-red-600" aria-hidden="true" />
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                Live Emergency Requests
              </h2>
              <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                Phase 6 Live Feed
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Active hospital requests from{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                public_emergency_requests
              </code>{" "}
              will stream here in Phase 6.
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

        {/* Live Request Placeholder Cards */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {PLACEHOLDER_REQUEST_SLOTS.map((slot) => (
            <article
              key={slot.id}
              className="flex flex-col justify-between rounded-2xl border border-dashed border-slate-300 bg-white p-5 shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600 text-sm font-bold text-white shadow-xs">
                      {slot.bloodGroup}
                    </span>
                    <div>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${slot.urgencyStyle}`}
                      >
                        {slot.urgency}
                      </span>
                      <p className="mt-1 text-xs font-medium text-slate-400">
                        Placeholder card · Phase 6
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {slot.radiusKm} km
                  </span>
                </div>

                <h3 className="mt-4 text-base font-semibold text-slate-800">
                  {slot.hospital}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Live hospital coordinates and verified fulfillment status load
                  here once Phase 6 is connected.
                </p>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-3.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <span>Fulfillment progress</span>
                  <span>{slot.unitsLabel}</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-1/3 rounded-full bg-slate-300" />
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Regional Map + Anonymized Donor Supply Placeholder Cards */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-red-600" aria-hidden="true" />
                  <h3 className="text-lg font-bold text-slate-900">
                    Live Emergency Request Map
                  </h3>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Interactive Leaflet + OpenStreetMap view showing active blood
                  requests and search radii.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200">
                Phase 6 Map
              </span>
            </div>

            <div className="mt-5 flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-red-600 shadow-xs ring-1 ring-slate-200">
                <MapPin className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Geospatial Radar Ready
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                PostGIS radius rings and clickable hospital markers will render
                here without exposing any donor addresses.
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Droplet
                      className="h-5 w-5 text-red-600"
                      aria-hidden="true"
                    />
                    <h3 className="text-lg font-bold text-slate-900">
                      Regional Donor Supply
                    </h3>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    Anonymized eligible donor counts per blood group.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  Zero PII
                </span>
              </div>

              <div className="mt-5 grid grid-cols-4 gap-2.5">
                {BLOOD_GROUPS.map((group) => (
                  <div
                    key={group}
                    className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-3 text-center"
                  >
                    <span className="text-sm font-bold text-red-700">
                      {group}
                    </span>
                    <span className="mt-1 font-mono text-xs font-medium text-slate-400">
                      --
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
              <span className="flex items-center gap-2 font-medium">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                Only aggregate counts are shown publicly.
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
