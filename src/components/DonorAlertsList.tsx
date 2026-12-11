"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowUpRight,
    Bell,
    CheckCircle2,
    Droplet,
    HeartPulse,
    Loader2,
    MapPin,
    Phone,
    XCircle,
} from "lucide-react";

export interface DonorAlertItem {
    requestId: string;
    hospitalName: string;
    city: string;
    patientBloodGroup: string;
    unitsNeeded: number;
    unitsFulfilled: number;
    urgency: "CRITICAL" | "HIGH" | "STANDARD" | string;
    requestStatus: "OPEN" | "PARTIAL" | "FULFILLED" | "EXPIRED" | string;
    distanceKm: number | null;
    donorResponse: "PENDING" | "ACCEPTED" | "DECLINED" | string;
    sentAt: string;
    requesterName: string;
    contactPhone: string;
}

interface DonorAlertsListProps {
    initialAlerts: DonorAlertItem[];
    donorBloodGroup: string;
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

export function DonorAlertsList({
    initialAlerts,
    donorBloodGroup,
}: DonorAlertsListProps) {
    const router = useRouter();
    const [alerts, setAlerts] = useState<DonorAlertItem[]>(initialAlerts);
    const [submittingKey, setSubmittingKey] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    async function handleRespond(
        requestId: string,
        action: "ACCEPTED" | "DECLINED"
    ) {
        setErrorMsg(null);
        setSubmittingKey(`${requestId}:${action}`);

        try {
            const res = await fetch(`/api/requests/${requestId}/respond`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action }),
            });

            const data = await res.json();
            if (!res.ok) {
                setErrorMsg(data.error || "Failed to submit your response.");
                return;
            }

            setAlerts((prev) =>
                prev.map((item) =>
                    item.requestId === requestId
                        ? {
                            ...item,
                            donorResponse: data.donorResponse ?? action,
                            unitsFulfilled:
                                typeof data.unitsFulfilled === "number"
                                    ? data.unitsFulfilled
                                    : item.unitsFulfilled,
                            requestStatus: data.status ?? item.requestStatus,
                            requesterName:
                                data.requesterContact?.requester_name ?? item.requesterName,
                            contactPhone:
                                data.requesterContact?.contact_phone ?? item.contactPhone,
                        }
                        : item
                )
            );

            router.refresh();
        } catch {
            setErrorMsg("Network error while recording your response.");
        } finally {
            setSubmittingKey(null);
        }
    }

    const pendingCount = alerts.filter(
        (a) =>
            a.donorResponse === "PENDING" &&
            (a.requestStatus === "OPEN" || a.requestStatus === "PARTIAL")
    ).length;

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-100">
                        <HeartPulse className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-slate-900">
                            Nearby Emergency Alerts
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Compatible requests matched to your {donorBloodGroup} profile
                        </p>
                    </div>
                </div>

                <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pendingCount > 0
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                >
                    {pendingCount > 0 ? `${pendingCount} Action Needed` : `${alerts.length} Total`}
                </span>
            </div>

            {errorMsg && (
                <div
                    role="alert"
                    className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                    {errorMsg}
                </div>
            )}

            {alerts.length === 0 ? (
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/80 p-5 text-center">
                    <Bell className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
                    <p className="mt-2.5 text-sm font-semibold text-slate-800">
                        No Emergency Alerts Yet
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        When an emergency request matches your{" "}
                        <span className="font-semibold text-slate-700">
                            {donorBloodGroup}
                        </span>{" "}
                        blood group within search radius, it will appear here for one-click
                        response.
                    </p>
                    <Link
                        href="/"
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
                    >
                        <span>Browse all live requests</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                </div>
            ) : (
                <ul className="mt-4 space-y-3.5">
                    {alerts.map((alert) => {
                        const isClosed =
                            alert.requestStatus === "FULFILLED" ||
                            alert.requestStatus === "EXPIRED";
                        const isAccepted = alert.donorResponse === "ACCEPTED";
                        const isDeclined = alert.donorResponse === "DECLINED";
                        const isAccepting = submittingKey === `${alert.requestId}:ACCEPTED`;
                        const isDeclining = submittingKey === `${alert.requestId}:DECLINED`;
                        const isBusy = isAccepting || isDeclining;

                        return (
                            <li
                                key={alert.requestId}
                                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-slate-300"
                            >
                                <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex items-center gap-2.5">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-xs font-extrabold text-white shadow-2xs">
                                            {alert.patientBloodGroup}
                                        </span>
                                        <div>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span
                                                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${getUrgencyBadgeClass(alert.urgency)}`}
                                                >
                                                    {alert.urgency}
                                                </span>
                                                {alert.distanceKm !== null && (
                                                    <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500">
                                                        <MapPin className="h-3 w-3 text-red-500" aria-hidden="true" />
                                                        {alert.distanceKm} km away
                                                    </span>
                                                )}
                                            </div>
                                            <h3 className="mt-1 text-sm font-bold text-slate-900">
                                                {alert.hospitalName}
                                            </h3>
                                            <p className="text-xs text-slate-500">
                                                {alert.city} · {alert.unitsFulfilled}/{alert.unitsNeeded}{" "}
                                                units fulfilled
                                            </p>
                                        </div>
                                    </div>

                                    <Link
                                        href={`/requests/${alert.requestId}`}
                                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                                    >
                                        <span>Tracker</span>
                                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </Link>
                                </div>

                                {isAccepted && (
                                    <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-emerald-900">
                                        <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                                            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                                            <span>You accepted this emergency request</span>
                                        </div>
                                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-emerald-800">
                                            <span>Coordinator: {alert.requesterName}</span>
                                            <a
                                                href={`tel:${alert.contactPhone}`}
                                                className="inline-flex items-center gap-1 font-bold underline"
                                            >
                                                <Phone className="h-3 w-3" aria-hidden="true" />
                                                {alert.contactPhone}
                                            </a>
                                        </p>
                                    </div>
                                )}

                                {isDeclined && !isAccepted && (
                                    <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600">
                                        <XCircle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                        <span>Declined — you can still accept if still open</span>
                                    </div>
                                )}

                                {!isClosed ? (
                                    <div className="mt-3 flex items-center gap-2">
                                        {!isAccepted && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => handleRespond(alert.requestId, "ACCEPTED")}
                                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                                            >
                                                {isAccepting ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                                ) : (
                                                    <Droplet className="h-3.5 w-3.5" aria-hidden="true" />
                                                )}
                                                <span>I Can Donate</span>
                                            </button>
                                        )}

                                        {!isDeclined && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => handleRespond(alert.requestId, "DECLINED")}
                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                                            >
                                                {isDeclining && (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                                )}
                                                <span>{isAccepted ? "Cancel Offer" : "Decline"}</span>
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="mt-3 rounded-lg bg-slate-100 px-3 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                        Request {alert.requestStatus}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}