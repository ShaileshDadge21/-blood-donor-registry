import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { canDonateTo, isBloodGroup } from "@/lib/blood";
import { calculateDistanceKm, parsePostGISPoint } from "@/lib/geo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { respondToRequestSchema } from "@/lib/validations/request";

const uuidSchema = z.uuid();

export async function POST(
  request: Request,
  context: RouteContext<"/api/requests/[id]/respond">
) {
  try {
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json(
        { error: "Invalid emergency request ID." },
        { status: 400 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsedBody = respondToRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message ||
            "Invalid donor response payload.",
        },
        { status: 400 }
      );
    }

    const { action, token } = parsedBody.data;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const adminSupabase = createAdminClient();

    const { data: reqRow, error: reqError } = await adminSupabase
      .from("emergency_requests")
      .select(
        "id, patient_blood_group, units_needed, units_fulfilled, status, requester_name, contact_phone, location"
      )
      .eq("id", parsedId.data)
      .maybeSingle();

    if (reqError) {
      return NextResponse.json(
        { error: reqError.message || "Failed to look up emergency request." },
        { status: 500 }
      );
    }

    if (!reqRow) {
      return NextResponse.json(
        { error: "Emergency request not found." },
        { status: 404 }
      );
    }

    let donorId: string | null = null;
    let donorLocation: unknown = null;

    if (token) {
      const { data: tokenRow } = await adminSupabase
        .from("request_notifications")
        .select("donor_id")
        .eq("request_id", parsedId.data)
        .eq("response_token", token)
        .maybeSingle();

      if (!tokenRow) {
        return NextResponse.json(
          { error: "Invalid or expired response token for this request." },
          { status: 403 }
        );
      }

      if (user && user.id !== tokenRow.donor_id) {
        return NextResponse.json(
          { error: "This response link belongs to a different donor account." },
          { status: 403 }
        );
      }

      donorId = tokenRow.donor_id;
    } else if (user) {
      const { data: donorRow } = await adminSupabase
        .from("donors")
        .select("id, blood_group, location")
        .eq("id", user.id)
        .maybeSingle();

      if (!donorRow) {
        return NextResponse.json(
          {
            error:
              "Please complete your donor registration profile before responding.",
          },
          { status: 400 }
        );
      }

      const { data: existingAlert } = await adminSupabase
        .from("request_notifications")
        .select("id")
        .eq("request_id", parsedId.data)
        .eq("donor_id", user.id)
        .limit(1)
        .maybeSingle();

      const compatible =
        isBloodGroup(donorRow.blood_group) &&
        isBloodGroup(reqRow.patient_blood_group) &&
        canDonateTo(donorRow.blood_group, reqRow.patient_blood_group);

      if (!existingAlert && !compatible) {
        return NextResponse.json(
          {
            error: `Your blood group (${donorRow.blood_group}) is not compatible with ${reqRow.patient_blood_group}.`,
          },
          { status: 403 }
        );
      }

      donorId = donorRow.id;
      donorLocation = donorRow.location;
    } else {
      return NextResponse.json(
        { error: "Please sign in to respond to this emergency request." },
        { status: 401 }
      );
    }

    const { data: existingDonorNotifs } = await adminSupabase
      .from("request_notifications")
      .select("id, donor_response")
      .eq("request_id", parsedId.data)
      .eq("donor_id", donorId);

    const alreadyAccepted = (existingDonorNotifs ?? []).some(
      (n) => n.donor_response === "ACCEPTED"
    );

    if (action === "ACCEPTED" && !alreadyAccepted) {
      if (reqRow.status === "EXPIRED") {
        return NextResponse.json(
          { error: "This emergency request has been closed or expired." },
          { status: 409 }
        );
      }
      if (reqRow.status === "FULFILLED") {
        return NextResponse.json(
          { error: "This emergency request has already been fulfilled." },
          { status: 409 }
        );
      }
    }

    const nowIso = new Date().toISOString();

    if (existingDonorNotifs && existingDonorNotifs.length > 0) {
      const { error: updateNotifError } = await adminSupabase
        .from("request_notifications")
        .update({
          donor_response: action,
          responded_at: nowIso,
        })
        .eq("request_id", parsedId.data)
        .eq("donor_id", donorId);

      if (updateNotifError) {
        return NextResponse.json(
          {
            error:
              updateNotifError.message || "Failed to update donor response.",
          },
          { status: 500 }
        );
      }
    } else {
      const reqCoords = parsePostGISPoint(reqRow.location);
      const donorCoords = parsePostGISPoint(donorLocation);
      const distanceKm =
        reqCoords && donorCoords
          ? calculateDistanceKm(
              donorCoords.lat,
              donorCoords.lng,
              reqCoords.lat,
              reqCoords.lng
            )
          : null;

      const { error: insertNotifError } = await adminSupabase
        .from("request_notifications")
        .insert({
          request_id: parsedId.data,
          donor_id: donorId,
          channel: "EMAIL",
          delivery_status: "IN_APP",
          donor_response: action,
          distance_km: distanceKm,
          responded_at: nowIso,
        });

      if (insertNotifError) {
        return NextResponse.json(
          {
            error:
              insertNotifError.message || "Failed to record donor response.",
          },
          { status: 500 }
        );
      }
    }

    // Recompute distinct accepted donors and keep request fulfillment status accurate
    const { data: acceptedRows } = await adminSupabase
      .from("request_notifications")
      .select("donor_id")
      .eq("request_id", parsedId.data)
      .eq("donor_response", "ACCEPTED");

    const distinctAcceptedCount = new Set(
      (acceptedRows ?? []).map((r) => r.donor_id)
    ).size;

    let nextStatus = reqRow.status;
    if (reqRow.status !== "EXPIRED") {
      if (distinctAcceptedCount >= reqRow.units_needed) {
        nextStatus = "FULFILLED";
      } else if (distinctAcceptedCount > 0) {
        nextStatus = "PARTIAL";
      } else {
        nextStatus = "OPEN";
      }
    }

    const { error: updateReqError } = await adminSupabase
      .from("emergency_requests")
      .update({
        units_fulfilled: distinctAcceptedCount,
        status: nextStatus,
      })
      .eq("id", parsedId.data);

    if (updateReqError) {
      return NextResponse.json(
        {
          error:
            updateReqError.message ||
            "Response saved, but updating request fulfillment failed.",
        },
        { status: 500 }
      );
    }

    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath(`/requests/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      donorResponse: action,
      unitsFulfilled: distinctAcceptedCount,
      status: nextStatus,
      requesterContact:
        action === "ACCEPTED"
          ? {
              requester_name: reqRow.requester_name,
              contact_phone: reqRow.contact_phone,
            }
          : null,
    });
  } catch (err) {
    console.error("[api/requests/[id]/respond POST] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to record donor response." },
      { status: 500 }
    );
  }
}
