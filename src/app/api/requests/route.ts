import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  dispatchEmergencyAlerts,
  type MatchedDonorRecord,
} from "@/lib/notifications";
import { createEmergencyRequestSchema } from "@/lib/validations/request";
import { attachOwnedRequestCookie } from "@/app/api/requests/_lib/request-auth";

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsed = createEmergencyRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Please check the highlighted emergency request fields.",
          fieldErrors: z.flattenError(parsed.error).fieldErrors,
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const adminSupabase = createAdminClient();
    const payload = parsed.data;

    // 1. Insert emergency request using PostGIS helper RPC
    const { data: requestId, error: createError } = await adminSupabase.rpc(
      "create_emergency_request",
      {
        p_requester_name: payload.requester_name,
        p_hospital_name: payload.hospital_name,
        p_patient_blood_group: payload.patient_blood_group,
        p_units_needed: payload.units_needed,
        p_urgency: payload.urgency,
        p_contact_phone: payload.contact_phone,
        p_city: payload.city,
        p_lat: payload.lat,
        p_lng: payload.lng,
        p_search_radius_km: payload.search_radius_km,
        p_created_by: user?.id ?? null,
      }
    );

    if (createError || typeof requestId !== "string") {
      return NextResponse.json(
        {
          error:
            createError?.message || "Failed to create emergency blood request.",
        },
        { status: 500 }
      );
    }

    // 2. Match eligible donors via PostGIS + ABO/Rh + 90-day cooldown RPC
    const { data: matchedRows, error: matchError } = await adminSupabase.rpc(
      "find_eligible_donors",
      {
        req_blood_group: payload.patient_blood_group,
        req_lat: payload.lat,
        req_lng: payload.lng,
        radius_km: payload.search_radius_km,
      }
    );

    if (matchError) {
      console.error(
        "[api/requests] find_eligible_donors RPC failed:",
        matchError.message
      );
      return NextResponse.json(
        {
          error:
            matchError.message || "Request saved but donor matching failed.",
        },
        { status: 500 }
      );
    }

    const matchedDonors = (matchedRows ?? []) as MatchedDonorRecord[];
    const emailTokensByDonor = new Map<string, string>();
    const pushTokensByDonor = new Map<string, string>();

    for (const donor of matchedDonors) {
      emailTokensByDonor.set(donor.donor_id, crypto.randomUUID());
      if (donor.push_subscription) {
        pushTokensByDonor.set(donor.donor_id, crypto.randomUUID());
      }
    }

    // 3. Dispatch Web Push + Resend emails in parallel
    const dispatchResult = await dispatchEmergencyAlerts({
      request: {
        id: requestId,
        hospital_name: payload.hospital_name,
        patient_blood_group: payload.patient_blood_group,
        units_needed: payload.units_needed,
        urgency: payload.urgency,
        city: payload.city,
      },
      matchedDonors,
      emailTokensByDonor,
      pushTokensByDonor,
    });

    // 4. Clean up expired Web Push subscriptions (410 / 404)
    if (dispatchResult.expiredPushDonorIds.length > 0) {
      await adminSupabase
        .from("donors")
        .update({
          push_subscription: null,
          updated_at: new Date().toISOString(),
        })
        .in("id", dispatchResult.expiredPushDonorIds);
    }

    // 5. Persist alert tracking rows in request_notifications
    if (dispatchResult.outcomes.length > 0) {
      const notificationRows = dispatchResult.outcomes.map((outcome) => ({
        request_id: requestId,
        donor_id: outcome.donorId,
        channel: outcome.channel,
        delivery_status: outcome.deliveryStatus,
        donor_response: "PENDING",
        response_token: outcome.token,
        distance_km: outcome.distanceKm,
      }));

      const { error: notifyInsertError } = await adminSupabase
        .from("request_notifications")
        .insert(notificationRows);

      if (notifyInsertError) {
        console.error(
          "[api/requests] request_notifications insert error:",
          notifyInsertError.message
        );
      }
    }

    revalidatePath("/");
    revalidatePath("/dashboard");

    const cookieStore = await cookies();
    const response = NextResponse.json(
      {
        requestId,
        matchedCount: matchedDonors.length,
        pushSentCount: dispatchResult.pushSentCount,
        emailSentCount: dispatchResult.emailSentCount,
      },
      { status: 201 }
    );

    attachOwnedRequestCookie(response, requestId, cookieStore);
    return response;
  } catch (err) {
    console.error("[api/requests] Unexpected error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error dispatching emergency request.",
      },
      { status: 500 }
    );
  }
}
