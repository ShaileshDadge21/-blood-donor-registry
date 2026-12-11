"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Droplet,
  ExternalLink,
  HeartHandshake,
  Loader2,
  MapPin,
  Phone,
  Radar,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import type { RequestStatus, UrgencyLevel } from "@/lib/blood";
import { ReadOnlyRequestMap } from "@/components/ReadOnlyRequestMap";

interface RequestDetailPayload {
  request: {
    id: string;
    hospital_name: string;
    patient_blood_group: string;
    units_needed: number;
    units_fulfilled: number;
    urgency: UrgencyLevel;
    city: string;
    lat: number | null;
    lng: number | null;
    search_radius_km: number;
    status: RequestStatus;
    created_at: string;
    requester_name: string | null;
    contact_phone: string | null;
  };
  stats: {
    matchedCount: number;
    acceptedCount: number;
    declinedCount: number;
    pendingCount: number;
  };
  responses: Array<{
    donorId: string;
    donorName: string | null;
    donorPhone: string | null;
    donorBloodGroup: string | null;
    distanceKm: number | null;
    donorResponse: "PENDING" | "ACCEPTED" | "DECLINED";
    sentAt: string;
    respondedAt: string | null;
    isCurrentUser: boolean;
  }>;
  viewer: {
    isRequester: boolean;
    isAuthenticated: boolean;
    hasDonorProfile: boolean;
    isCompatibleDonor: boolean;
    canRespond: boolean;
    currentDonorResponse: "PENDING" | "ACCEPTED" | "DECLINED" | null;
    hasValidToken: boolean;
  };
}

const URGENCY_BADGES: Record<UrgencyLevel, string> = {
  CRITICAL: "bg-red-100 text-red-800 ring-red-200",
  HIGH: "bg-amber-100 text-amber-800 ring-amber-200",
  STANDARD: "bg-slate-100 text-slate-700 ring-slate-200",
};

const STATUS_BADGES: Record<RequestStatus, { label: string; style: string }> = {
  OPEN: {
    label: "Open",
    style: "bg-red-50 text-red-700 ring-red-200",
  },
  PARTIAL: {
    label: "Partially Matched",
    style: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  FULFILLED: {
    label: "Fulfilled",
    style: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  EXPIRED: {
    label: "Closed",
    style: "bg-slate-100 text-slate-700 ring-slate-200",
  },
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function RequestTrackerClient({ requestId }: { requestId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const matchedParam = searchParams.get("matched");
  const pushParam = searchParams.get("push");
  const emailParam = searchParams.get("email");

  const [data, setData] = useState<RequestDetailPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [respondingAction, setRespondingAction] = useState<
    "ACCEPTED" | "DECLINED" | null
  >(null);
  const [updatingStatus, setUpdatingStatus] = useState<
    "FULFILLED" | "EXPIRED" | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadRequestDetails = useCallback(
    async (silent = false) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setLoadError(null);

      try {
        const query = token ? `?token=${encodeURIComponent(token)}` : "";
        const response = await fetch(`/api/requests/${requestId}${query}`, {
          cache: "no-store",
        });

        const payload = (await response.json()) as RequestDetailPayload & {
          error?: string;
        };

        if (!response.ok) {
          setLoadError(payload.error || "Unable to load emergency request.");
          setIsLoading(false);
          setIsRefreshing(false);
          return;
        }

        setData(payload);
        setIsLoading(false);
        setIsRefreshing(false);
      } catch {
        setLoadError("Network error while loading request details.");
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [requestId, token]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRequestDetails(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRequestDetails]);

  async function handleDonorRespond(action: "ACCEPTED" | "DECLINED") {
    setActionError(null);
    setActionSuccess(null);
    setRespondingAction(action);

    try {
      const response = await fetch(`/api/requests/${requestId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(token ? { token } : {}),
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        donorResponse?: string;
      };

      if (!response.ok) {
        setActionError(payload.error || "Could not submit your response.");
        setRespondingAction(null);
        return;
      }

      setActionSuccess(
        action === "ACCEPTED"
          ? "Thank you! Your commitment is confirmed and requester contact details are unlocked below."
          : "You have declined this emergency request."
      );
      setRespondingAction(null);
      await loadRequestDetails(true);
      router.refresh();
    } catch {
      setActionError("Network error while recording your response.");
      setRespondingAction(null);
    }
  }

  async function handleStatusChange(nextStatus: "FULFILLED" | "EXPIRED") {
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStatus(nextStatus);

    try {
      const response = await fetch(`/api/requests/${requestId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setActionError(payload.error || "Failed to update request status.");
        setUpdatingStatus(null);
        return;
      }

      setActionSuccess(
        nextStatus === "FULFILLED"
          ? "Emergency request marked as fulfilled."
          : "Emergency request closed."
      );
      setUpdatingStatus(null);
      await loadRequestDetails(true);
      router.refresh();
    } catch {
      setActionError("Network error while updating request status.");
      setUpdatingStatus(null);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading request">
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-7" />
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
        <AlertCircle
          className="mx-auto h-8 w-8 text-red-600"
          aria-hidden="true"
        />
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          Request Unavailable
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {loadError || "This emergency blood request could not be found."}
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Live Requests</span>
        </Link>
      </div>
    );
  }

  const { request: req, stats, responses, viewer } = data;
  const statusMeta = STATUS_BADGES[req.status];
  const progressPercent = Math.min(
    100,
    Math.round((req.units_fulfilled / Math.max(1, req.units_needed)) * 100)
  );
  const googleMapsUrl =
    req.lat !== null && req.lng !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${req.lat},${req.lng}`
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>All Live Requests</span>
        </Link>

        <button
          type="button"
          onClick={() => void loadRequestDetails(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Refreshing..." : "Refresh Live Status"}</span>
        </button>
      </div>

      {matchedParam !== null && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-950"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold">Emergency Request Broadcasted</p>
              <p className="mt-0.5 text-xs text-emerald-800">
                Matched <strong>{matchedParam}</strong> eligible donor(s) within{" "}
                {req.search_radius_km} km ·{" "}
                <strong>{emailParam ?? "0"}</strong> email alert(s) and{" "}
                <strong>{pushParam ?? "0"}</strong> push notification(s) sent.
              </p>
            </div>
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
            aria-hidden="true"
          />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Main Request Summary Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-red-600 text-white shadow-sm shadow-red-600/20">
              <span className="text-xl font-extrabold leading-none">
                {req.patient_blood_group}
              </span>
              <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-red-100">
                Needed
              </span>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${URGENCY_BADGES[req.urgency]}`}
                >
                  {req.urgency}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${statusMeta.style}`}
                >
                  {statusMeta.label}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  <Radar className="h-3 w-3 text-red-600" aria-hidden="true" />
                  {req.search_radius_km} km radius
                </span>
              </div>

              <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
                {req.hospital_name}
              </h1>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-red-600" aria-hidden="true" />
                  {req.city}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  Posted {formatDateTime(req.created_at)}
                </span>
              </div>
            </div>
          </div>

          {/* Requester Management Controls */}
          {viewer.isRequester && (
            <div className="flex flex-wrap items-center gap-2.5">
              {req.status !== "FULFILLED" && (
                <button
                  type="button"
                  disabled={updatingStatus !== null}
                  onClick={() => void handleStatusChange("FULFILLED")}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-60"
                >
                  {updatingStatus === "FULFILLED" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Mark as Fulfilled</span>
                </button>
              )}

              {(req.status === "OPEN" || req.status === "PARTIAL") && (
                <button
                  type="button"
                  disabled={updatingStatus !== null}
                  onClick={() => void handleStatusChange("EXPIRED")}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                >
                  {updatingStatus === "EXPIRED" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Close Request</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Fulfillment Progress */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Donor Commitments / Units Fulfilled</span>
            <span>
              {req.units_fulfilled} / {req.units_needed} unit
              {req.units_needed === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${
                req.status === "FULFILLED" ? "bg-emerald-600" : "bg-red-600"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Hospital Location & Directions */}
        <section className="space-y-6 lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Hospital Location
                </h2>
                <p className="text-xs text-slate-500">
                  {req.lat !== null && req.lng !== null
                    ? `${req.lat.toFixed(5)}, ${req.lng.toFixed(5)}`
                    : req.city}
                </p>
              </div>
              {googleMapsUrl && (
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <span>Google Maps Directions</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            {req.lat !== null && req.lng !== null ? (
              <ReadOnlyRequestMap
                lat={req.lat}
                lng={req.lng}
                searchRadiusKm={req.search_radius_km}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Coordinates unavailable for map preview.
              </div>
            )}
          </div>

          {/* Unlocked Requester Contact Details */}
          {req.contact_phone && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Direct Coordinator Contact Unlocked
                  </span>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">
                    {req.requester_name ?? "Hospital Coordinator"}
                  </h2>
                  <a
                    href={`tel:${req.contact_phone}`}
                    className="mt-1 inline-flex items-center gap-1.5 text-base font-bold text-emerald-800 hover:underline"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    <span>{req.contact_phone}</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Donor Action Panel & Live Donor Responses */}
        <section className="space-y-6 lg:col-span-6">
          {/* Donor Response Actions */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-bold text-slate-900">
              Donor Response
            </h2>

            {viewer.canRespond ? (
              <div className="mt-3 space-y-4">
                <p className="text-sm text-slate-600">
                  {viewer.currentDonorResponse === "ACCEPTED"
                    ? "You have accepted this request. Please coordinate directly with the hospital contact."
                    : viewer.currentDonorResponse === "DECLINED"
                      ? "You previously declined this request. You can still accept if you become available."
                      : "Confirm if you can reach this hospital and donate."}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={
                      respondingAction !== null ||
                      viewer.currentDonorResponse === "ACCEPTED" ||
                      req.status === "EXPIRED" ||
                      req.status === "FULFILLED"
                    }
                    onClick={() => void handleDonorRespond("ACCEPTED")}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {respondingAction === "ACCEPTED" ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {viewer.currentDonorResponse === "ACCEPTED"
                        ? "Accepted"
                        : "I Can Donate"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      respondingAction !== null ||
                      viewer.currentDonorResponse === "DECLINED"
                    }
                    onClick={() => void handleDonorRespond("DECLINED")}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {respondingAction === "DECLINED" ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {viewer.currentDonorResponse === "DECLINED"
                        ? "Declined"
                        : "Decline"}
                    </span>
                  </button>
                </div>
              </div>
            ) : !viewer.isAuthenticated ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-slate-600">
                  Are you a compatible donor nearby? Sign in with your donor
                  account to accept this request and unlock the hospital
                  coordinator&apos;s phone number.
                </p>
                <Link
                  href={`/login?next=${encodeURIComponent(`/requests/${req.id}`)}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
                >
                  <span>Sign In to Respond</span>
                </Link>
              </div>
            ) : !viewer.hasDonorProfile ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-slate-600">
                  Complete your donor profile first so we can verify your blood
                  group and respond to this request.
                </p>
                <Link
                  href="/register-donor"
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
                >
                  <span>Register as Donor</span>
                </Link>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-600">
                Your registered blood group is not an ABO/Rh match for{" "}
                <span className="font-semibold text-slate-900">
                  {req.patient_blood_group}
                </span>
                . Share this link with compatible donors in {req.city}.
              </p>
            )}
          </div>

          {/* Live Matched & Notified Donor Responses */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-red-600" aria-hidden="true" />
                <h2 className="text-lg font-bold text-slate-900">
                  Matched &amp; Notified Donors
                </h2>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                {stats.matchedCount} Total Notified
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                <span className="block text-lg font-bold text-emerald-700">
                  {stats.acceptedCount}
                </span>
                <span className="text-[11px] font-medium text-emerald-800">
                  Accepted
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <span className="block text-lg font-bold text-slate-800">
                  {stats.pendingCount}
                </span>
                <span className="text-[11px] font-medium text-slate-600">
                  Pending
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <span className="block text-lg font-bold text-slate-600">
                  {stats.declinedCount}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  Declined
                </span>
              </div>
            </div>

            {responses.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-5 text-center text-xs text-slate-500">
                No eligible donors matched within {req.search_radius_km} km yet.
                Compatible signed-in donors can still respond directly from the
                live requests feed.
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-slate-100">
                {responses.map((item) => {
                  const badgeStyle =
                    item.donorResponse === "ACCEPTED"
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : item.donorResponse === "DECLINED"
                        ? "bg-slate-100 text-slate-600 ring-slate-200"
                        : "bg-amber-50 text-amber-800 ring-amber-200";

                  return (
                    <li
                      key={item.donorId}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-xs font-bold text-red-700 ring-1 ring-red-100">
                          {item.donorBloodGroup ?? (
                            <Droplet className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {item.donorName ?? "Eligible Matched Donor"}
                            </span>
                            {item.isCurrentUser && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                You
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            {item.distanceKm !== null && (
                              <span>{item.distanceKm.toFixed(1)} km away</span>
                            )}
                            {item.donorPhone && (
                              <a
                                href={`tel:${item.donorPhone}`}
                                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                              >
                                <UserCheck
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                {item.donorPhone}
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${badgeStyle}`}
                      >
                        {item.donorResponse}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
