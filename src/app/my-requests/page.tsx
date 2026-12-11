import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
    ArrowUpRight,
    CheckCircle2,
    ClipboardList,
    Clock,
    HeartPulse,
    MapPin,
    Plus,
    Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

interface RequestNotificationSummary {
    donor_id: string;
    donor_response: string;
}

interface MyEmergencyRequestRow {
    id: string;
    hospital_name: string;
    patient_blood_group: string;
    units_needed: number;
    units_fulfilled: number;
    urgency: string;
    city: string;
    search_radius_km: number;
    status: string;
    created_at: string;
    request_notifications: RequestNotificationSummary[] | null;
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

function getStatusBadgeClass(status: string): string {
    switch (status) {
        case "FULFILLED":
            return "bg-emerald-50 text-emerald-700 ring-emerald-200";
        case "PARTIAL":
            return "bg-amber-50 text-amber-800 ring-amber-200";
        case "EXPIRED":
            return "bg-slate-100 text-slate-600 ring-slate-200";
        default:
            return "bg-red-50 text-red-700 ring-red-200";
    }
}

function formatDateTime(isoDate: string): string {
    return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(new Date(isoDate));
}

function MyRequestsSkeleton() {
    return (
        <div className="space-y-4" aria-busy="true" aria-label="Loading your requests">
            {[1, 2, 3].map((i) => (
                <div
                    key={i}
                    className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
            ))}
        </div>
    );
}

async function MyRequestsContent() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login?next=/my-requests");
    }

    const { data: requests } = await supabase
        .from("emergency_requests")
        .select(
            `
      id,
      hospital_name,
      patient_blood_group,
      units_needed,
      units_fulfilled,
      urgency,
      city,
      search_radius_km,
      status,
      created_at,
      request_notifications (
        donor_id,
        donor_response
      )
    `
        )
        .eq("created_by", user.id)
        .order("created_at", { ascending: false });

    const myRequests = (requests ?? []) as MyEmergencyRequestRow[];

    if (myRequests.length === 0) {
        return (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-100">
                    <ClipboardList className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900">
                    No Emergency Requests Posted Yet
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                    When you submit an urgent hospital blood request, you can monitor
                    matched donors, live responses, and fulfillment progress here.
                </p>
                <Link
                    href="/request-blood"
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700"
                >
                    <HeartPulse className="h-4 w-4" aria-hidden="true" />
                    <span>Create Emergency Request</span>
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {myRequests.map((req) => {
                const notifications = req.request_notifications ?? [];
                const uniqueNotified = new Set(notifications.map((n) => n.donor_id)).size;
                const uniqueAccepted = new Set(
                    notifications
                        .filter((n) => n.donor_response === "ACCEPTED")
                        .map((n) => n.donor_id)
                ).size;

                const progressPercent = Math.min(
                    100,
                    Math.round(
                        (req.units_fulfilled / Math.max(1, req.units_needed)) * 100
                    )
                );

                return (
                    <article
                        key={req.id}
                        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-slate-300"
                    >
                        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                            <div className="flex items-start gap-4">
                                <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-red-600 text-white shadow-xs">
                                    <span className="text-lg font-extrabold leading-none">
                                        {req.patient_blood_group}
                                    </span>
                                    <span className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-red-100">
                                        Needed
                                    </span>
                                </div>

                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${getUrgencyBadgeClass(req.urgency)}`}
                                        >
                                            {req.urgency}
                                        </span>
                                        <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${getStatusBadgeClass(req.status)}`}
                                        >
                                            {req.status}
                                        </span>
                                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                            {formatDateTime(req.created_at)}
                                        </span>
                                    </div>

                                    <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                                        {req.hospital_name}
                                    </h2>

                                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                                        <span className="inline-flex items-center gap-1">
                                            <MapPin className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                                            {req.city} ({req.search_radius_km} km radius)
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                            {uniqueNotified} donor{uniqueNotified === 1 ? "" : "s"} alerted
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                            {uniqueAccepted} accepted
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
                                <Link
                                    href={`/requests/${req.id}`}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800"
                                >
                                    <span>Open Live Tracker</span>
                                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                            </div>
                        </div>

                        <div className="mt-5 border-t border-slate-100 pt-4">
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                                <span>Fulfillment Progress</span>
                                <span>
                                    {req.units_fulfilled} / {req.units_needed} unit
                                    {req.units_needed === 1 ? "" : "s"} fulfilled
                                </span>
                            </div>
                            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                    className={`h-full rounded-full transition-all ${req.status === "FULFILLED"
                                            ? "bg-emerald-600"
                                            : req.units_fulfilled > 0
                                                ? "bg-amber-500"
                                                : "bg-red-500"
                                        }`}
                                    style={{ width: `${Math.max(6, progressPercent)}%` }}
                                />
                            </div>
                        </div>
                    </article>
                );
            })}
        </div>
    );
}

export default function MyRequestsPage() {
    return (
        <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                        My Emergency Requests
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                        Track live donor responses, contact accepted donors, or close
                        fulfilled requests.
                    </p>
                </div>

                <Link
                    href="/request-blood"
                    className="inline-flex w-fit items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700"
                >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>New Request</span>
                </Link>
            </div>

            <Suspense fallback={<MyRequestsSkeleton />}>
                <MyRequestsContent />
            </Suspense>
        </div>
    );
}