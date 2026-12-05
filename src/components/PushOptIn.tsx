"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Loader2,
} from "lucide-react";

interface PushOptInProps {
  initialSubscribed: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

export function PushOptIn({ initialSubscribed }: PushOptInProps) {
  const router = useRouter();
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";

  const [isSubscribed, setIsSubscribed] = useState(initialSubscribed);
  const [isSupported, setIsSupported] = useState(true);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [isWorking, setIsWorking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function syncBrowserPushState() {
      const supported =
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;

      if (!supported) {
        if (!cancelled) setIsSupported(false);
        return;
      }

      if (!cancelled) {
        setIsSupported(true);
        setPermission(Notification.permission);
      }

      try {
        const registration = await navigator.serviceWorker.getRegistration("/sw.js");
        const existingSubscription = await registration?.pushManager.getSubscription();
        if (!cancelled && existingSubscription) {
          setIsSubscribed(true);
        }
      } catch {
        // Ignore passive check errors; user can still click Enable explicitly.
      }
    }

    void syncBrowserPushState();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleEnablePush() {
    setError(null);
    setStatusMessage(null);

    if (!isSupported) {
      setError("Push notifications are not supported by this browser.");
      return;
    }

    if (!vapidPublicKey) {
      setError(
        "Web Push is not configured yet (missing NEXT_PUBLIC_VAPID_PUBLIC_KEY). Email alerts remain active."
      );
      return;
    }

    setIsWorking(true);

    try {
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);

      if (permissionResult !== "granted") {
        setError(
          permissionResult === "denied"
            ? "Browser notification permission was denied. Enable notifications in site settings to receive instant push alerts."
            : "Notification permission prompt was dismissed."
        );
        setIsWorking(false);
        return;
      }

      await navigator.serviceWorker.register("/sw.js");
      const readyRegistration = await navigator.serviceWorker.ready;

      let subscription = await readyRegistration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await readyRegistration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error || "Failed to save browser push subscription.");
        setIsWorking(false);
        return;
      }

      setIsSubscribed(true);
      setStatusMessage("Browser push notifications enabled for emergency blood alerts.");
      setIsWorking(false);
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Could not subscribe to browser push notifications.";
      setError(
        `${message} Check that NEXT_PUBLIC_VAPID_PUBLIC_KEY is a valid VAPID public key.`
      );
      setIsWorking(false);
    }
  }

  async function handleDisablePush() {
    setError(null);
    setStatusMessage(null);
    setIsWorking(true);

    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration("/sw.js");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await subscription.unsubscribe();
        }
      }

      const response = await fetch("/api/push/subscribe", {
        method: "DELETE",
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setError(payload.error || "Failed to disable push notifications.");
        setIsWorking(false);
        return;
      }

      setIsSubscribed(false);
      setStatusMessage("Browser push alerts disabled. Email alerts remain active.");
      setIsWorking(false);
      router.refresh();
    } catch {
      setError("Could not disable push notifications. Please try again.");
      setIsWorking(false);
    }
  }

  const vapidMissing = !vapidPublicKey;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isSubscribed
                ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200"
                : "bg-red-50 text-red-600 ring-1 ring-red-100"
            }`}
          >
            {isSubscribed ? (
              <BellRing className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Bell className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Instant Push Alerts
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Receive real-time browser notifications when a nearby hospital needs
              your compatible blood group.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
            isSubscribed
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : "bg-slate-100 text-slate-700 ring-slate-200"
          }`}
        >
          {isSubscribed ? "Push Active" : "Not Enabled"}
        </span>
      </div>

      {vapidMissing && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>
            Web Push VAPID key (<code className="font-mono">NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>)
            is not configured yet. Configure VAPID keys in your environment to
            enable browser push notifications.
          </span>
        </div>
      )}

      {!vapidMissing && !isSupported && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-700">
          <BellOff
            className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
            aria-hidden="true"
          />
          <span>
            This browser does not support Service Worker Web Push notifications.
            You will still receive email alerts.
          </span>
        </div>
      )}

      {!vapidMissing && isSupported && permission === "denied" && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>
            Notifications are currently blocked in your browser site settings.
            Allow notifications for this site and click Enable Push Alerts.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
            aria-hidden="true"
          />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-900"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {isSubscribed ? (
          <button
            type="button"
            disabled={isWorking}
            onClick={handleDisablePush}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-500/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isWorking ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <BellOff className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isWorking ? "Updating..." : "Disable Push Alerts"}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isWorking || vapidMissing || !isSupported}
            onClick={handleEnablePush}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isWorking ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Bell className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {isWorking ? "Subscribing..." : "Enable Push Alerts"}
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
