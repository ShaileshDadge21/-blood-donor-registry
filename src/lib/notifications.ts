import { Resend } from "resend";
import * as webpush from "web-push";
import type { PushSubscription } from "web-push";

export interface MatchedDonorRecord {
  donor_id: string;
  full_name: string;
  blood_group: string;
  email: string;
  phone: string;
  push_subscription: unknown;
  distance_km: number | string;
}

export interface DispatchRequestSummary {
  id: string;
  hospital_name: string;
  patient_blood_group: string;
  units_needed: number;
  urgency: string;
  city: string;
}

export interface ChannelDispatchOutcome {
  donorId: string;
  channel: "EMAIL" | "PUSH";
  token: string;
  distanceKm: number;
  deliveryStatus: "SENT" | "FAILED" | "SKIPPED" | "EXPIRED";
}

export interface DispatchAlertsResult {
  pushSentCount: number;
  emailSentCount: number;
  expiredPushDonorIds: string[];
  outcomes: ChannelDispatchOutcome[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parsePushSubscription(raw: unknown): PushSubscription | null {
  if (!raw || typeof raw !== "object") return null;

  const candidate = raw as {
    endpoint?: unknown;
    expirationTime?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };

  if (
    typeof candidate.endpoint !== "string" ||
    candidate.endpoint.length === 0 ||
    !candidate.keys ||
    typeof candidate.keys.p256dh !== "string" ||
    typeof candidate.keys.auth !== "string"
  ) {
    return null;
  }

  return {
    endpoint: candidate.endpoint,
    expirationTime:
      typeof candidate.expirationTime === "number"
        ? candidate.expirationTime
        : null,
    keys: {
      p256dh: candidate.keys.p256dh,
      auth: candidate.keys.auth,
    },
  };
}

function normalizeDistanceKm(value: number | string): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function buildUrgentEmailHtml(params: {
  donorName: string;
  request: DispatchRequestSummary;
  distanceKm: number;
  ctaUrl: string;
}): string {
  const { donorName, request, distanceKm, ctaUrl } = params;
  const urgencyBadgeColor =
    request.urgency === "CRITICAL"
      ? "#dc2626"
      : request.urgency === "HIGH"
        ? "#d97706"
        : "#334155";

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; padding: 24px; color: #0f172a;">
      <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
        <div style="background-color: #dc2626; padding: 20px 24px; color: #ffffff;">
          <span style="display: inline-block; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; background-color: rgba(255,255,255,0.18); padding: 4px 10px; border-radius: 999px;">
            ${escapeHtml(request.urgency)} BLOOD ALERT
          </span>
          <h1 style="margin: 12px 0 0; font-size: 22px; line-height: 1.3;">
            Urgent Need: ${escapeHtml(request.patient_blood_group)} Blood (${request.units_needed} unit${request.units_needed === 1 ? "" : "s"})
          </h1>
        </div>
        <div style="padding: 24px;">
          <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5; color: #334155;">
            Hello ${escapeHtml(donorName)}, you are an eligible match located approximately <strong>${distanceKm.toFixed(1)} km</strong> away.
          </p>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; color: #64748b;">Blood Needed</td>
              <td style="padding: 10px 14px; font-size: 14px; font-weight: 700; color: #dc2626; text-align: right;">${escapeHtml(request.patient_blood_group)}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0;">Hospital</td>
              <td style="padding: 10px 14px; font-size: 14px; font-weight: 600; color: #0f172a; text-align: right; border-top: 1px solid #e2e8f0;">${escapeHtml(request.hospital_name)}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0;">City</td>
              <td style="padding: 10px 14px; font-size: 14px; font-weight: 600; color: #0f172a; text-align: right; border-top: 1px solid #e2e8f0;">${escapeHtml(request.city)}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0;">Urgency</td>
              <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: ${urgencyBadgeColor}; text-align: right; border-top: 1px solid #e2e8f0;">${escapeHtml(request.urgency)}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0;">Distance</td>
              <td style="padding: 10px 14px; font-size: 14px; font-weight: 600; color: #0f172a; text-align: right; border-top: 1px solid #e2e8f0;">${distanceKm.toFixed(1)} km</td>
            </tr>
          </table>
          <div style="text-align: center; margin: 24px 0;">
            <a href="${escapeHtml(ctaUrl)}" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 15px; padding: 13px 26px; border-radius: 10px;">
              Respond to Emergency Request
            </a>
          </div>
          <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
            Your phone number and email remain private until you accept the request. If the button does not work, open: <a href="${escapeHtml(ctaUrl)}" style="color: #dc2626;">${escapeHtml(ctaUrl)}</a>
          </p>
        </div>
      </div>
    </div>
  `;
}

/**
 * Dispatches parallel Web Push and Resend email alerts to matched eligible donors.
 * Failures or missing credentials skip gracefully without blocking request creation.
 */
export async function dispatchEmergencyAlerts(params: {
  request: DispatchRequestSummary;
  matchedDonors: MatchedDonorRecord[];
  emailTokensByDonor: Map<string, string>;
  pushTokensByDonor: Map<string, string>;
}): Promise<DispatchAlertsResult> {
  const { request, matchedDonors, emailTokensByDonor, pushTokensByDonor } =
    params;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
    "http://localhost:3000";

  const resendApiKey = process.env.RESEND_API_KEY?.trim() || "";
  const resendFrom =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "BloodBridge <onboarding@resend.dev>";
  const resendClient = resendApiKey ? new Resend(resendApiKey) : null;

  if (!resendClient) {
    console.warn(
      "[notifications] RESEND_API_KEY is missing; skipping emergency email dispatch."
    );
  }

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const rawVapidSubject = process.env.VAPID_SUBJECT?.trim() || "";
  const vapidSubject =
    rawVapidSubject.startsWith("mailto:") ||
      rawVapidSubject.startsWith("https:")
      ? rawVapidSubject
      : rawVapidSubject
        ? `mailto:${rawVapidSubject}`
        : "";

  const pushConfigured = Boolean(
    vapidPublicKey && vapidPrivateKey && vapidSubject
  );
  if (!pushConfigured) {
    console.warn(
      "[notifications] VAPID keys or VAPID_SUBJECT missing; skipping Web Push dispatch."
    );
  }

  const dispatchPromises: Array<Promise<ChannelDispatchOutcome>> = [];

  for (const donor of matchedDonors) {
    const distanceKm = normalizeDistanceKm(donor.distance_km);
    const emailToken = emailTokensByDonor.get(donor.donor_id);

    if (emailToken) {
      if (!resendClient || !donor.email) {
        dispatchPromises.push(
          Promise.resolve({
            donorId: donor.donor_id,
            channel: "EMAIL",
            token: emailToken,
            distanceKm,
            deliveryStatus: "SKIPPED",
          })
        );
      } else {
        const ctaUrl = `${appUrl}/requests/${request.id}?token=${emailToken}`;
        dispatchPromises.push(
          resendClient.emails
            .send({
              from: resendFrom,
              to: donor.email,
              subject: `[${request.urgency}] ${request.patient_blood_group} Blood Needed at ${request.hospital_name}`,
              html: buildUrgentEmailHtml({
                donorName: donor.full_name,
                request,
                distanceKm,
                ctaUrl,
              }),
            })
            .then(({ error }) => {
              if (error) {
                console.warn(
                  `[notifications] Resend email failed for donor ${donor.donor_id}:`,
                  error.message
                );
                return {
                  donorId: donor.donor_id,
                  channel: "EMAIL" as const,
                  token: emailToken,
                  distanceKm,
                  deliveryStatus: "FAILED" as const,
                };
              }
              return {
                donorId: donor.donor_id,
                channel: "EMAIL" as const,
                token: emailToken,
                distanceKm,
                deliveryStatus: "SENT" as const,
              };
            })
            .catch((err) => {
              console.warn(
                `[notifications] Resend exception for donor ${donor.donor_id}:`,
                err instanceof Error ? err.message : err
              );
              return {
                donorId: donor.donor_id,
                channel: "EMAIL" as const,
                token: emailToken,
                distanceKm,
                deliveryStatus: "FAILED" as const,
              };
            })
        );
      }
    }

    const pushToken = pushTokensByDonor.get(donor.donor_id);
    const pushSubscription = parsePushSubscription(donor.push_subscription);

    if (pushToken && pushSubscription) {
      if (!pushConfigured) {
        dispatchPromises.push(
          Promise.resolve({
            donorId: donor.donor_id,
            channel: "PUSH",
            token: pushToken,
            distanceKm,
            deliveryStatus: "SKIPPED",
          })
        );
      } else {
        const payload = JSON.stringify({
          title: `${request.urgency}: ${request.patient_blood_group} Blood Needed`,
          body: `${request.hospital_name} (${request.city}) · ${distanceKm.toFixed(1)} km away`,
          url: `/requests/${request.id}?token=${pushToken}`,
        });

        dispatchPromises.push(
          webpush
            .sendNotification(pushSubscription, payload, {
              TTL: 3600,
              urgency: request.urgency === "CRITICAL" ? "high" : "normal",
              vapidDetails: {
                subject: vapidSubject,
                publicKey: vapidPublicKey,
                privateKey: vapidPrivateKey,
              },
            })
            .then(() => ({
              donorId: donor.donor_id,
              channel: "PUSH" as const,
              token: pushToken,
              distanceKm,
              deliveryStatus: "SENT" as const,
            }))
            .catch((err: unknown) => {
              const statusCode =
                typeof err === "object" &&
                  err !== null &&
                  "statusCode" in err &&
                  typeof (err as { statusCode?: unknown }).statusCode === "number"
                  ? (err as { statusCode: number }).statusCode
                  : null;

              if (statusCode === 410 || statusCode === 404) {
                return {
                  donorId: donor.donor_id,
                  channel: "PUSH" as const,
                  token: pushToken,
                  distanceKm,
                  deliveryStatus: "EXPIRED" as const,
                };
              }

              console.warn(
                `[notifications] Web Push failed for donor ${donor.donor_id}:`,
                err instanceof Error ? err.message : err
              );
              return {
                donorId: donor.donor_id,
                channel: "PUSH" as const,
                token: pushToken,
                distanceKm,
                deliveryStatus: "FAILED" as const,
              };
            })
        );
      }
    }
  }

  const settled = await Promise.allSettled(dispatchPromises);
  const outcomes: ChannelDispatchOutcome[] = [];
  const expiredPushDonorIds: string[] = [];
  let pushSentCount = 0;
  let emailSentCount = 0;

  for (const item of settled) {
    if (item.status !== "fulfilled") continue;
    const outcome = item.value;
    outcomes.push(outcome);

    if (outcome.channel === "EMAIL" && outcome.deliveryStatus === "SENT") {
      emailSentCount += 1;
    } else if (outcome.channel === "PUSH") {
      if (outcome.deliveryStatus === "SENT") {
        pushSentCount += 1;
      } else if (outcome.deliveryStatus === "EXPIRED") {
        expiredPushDonorIds.push(outcome.donorId);
      }
    }
  }

  return {
    pushSentCount,
    emailSentCount,
    expiredPushDonorIds,
    outcomes,
  };
}
