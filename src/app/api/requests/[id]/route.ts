import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { canDonateTo, isBloodGroup } from "@/lib/blood";
import { parsePostGISPoint } from "@/lib/geo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isRequestCreator } from "@/app/api/requests/_lib/request-auth";

const uuidSchema = z.uuid();

interface RawNotificationRow {
  id: string;
  donor_id: string;
  channel: "EMAIL" | "PUSH";
  delivery_status: string;
  donor_response: "PENDING" | "ACCEPTED" | "DECLINED";
  response_token: string;
  distance_km: number | string | null;
  sent_at: string;
  responded_at: string | null;
}

interface DonorSummaryRow {
  id: string;
  full_name: string;
  blood_group: string;
  phone: string;
}

const RESPONSE_PRIORITY: Record<"PENDING" | "ACCEPTED" | "DECLINED", number> = {
  ACCEPTED: 3,
  DECLINED: 2,
  PENDING: 1,
};

export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/requests/[id]">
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

    const rawToken = request.nextUrl.searchParams.get("token");
    const parsedToken = rawToken ? uuidSchema.safeParse(rawToken) : null;
    const validToken = parsedToken?.success ? parsedToken.data : null;

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const cookieStore = await cookies();

    const adminSupabase = createAdminClient();
    const { data: reqRow, error: reqError } = await adminSupabase
      .from("emergency_requests")
      .select(
        "id, requester_name, hospital_name, patient_blood_group, units_needed, units_fulfilled, urgency, contact_phone, city, location, search_radius_km, status, created_by, created_at"
      )
      .eq("id", parsedId.data)
      .maybeSingle();

    if (reqError) {
      return NextResponse.json(
        { error: reqError.message || "Failed to load emergency request." },
        { status: 500 }
      );
    }

    if (!reqRow) {
      return NextResponse.json(
        { error: "Emergency request not found." },
        { status: 404 }
      );
    }

    const { data: rawNotifData } = await adminSupabase
      .from("request_notifications")
      .select(
        "id, donor_id, channel, delivery_status, donor_response, response_token, distance_km, sent_at, responded_at"
      )
      .eq("request_id", parsedId.data)
      .order("sent_at", { ascending: false });

    const rawNotifications = (rawNotifData ?? []) as RawNotificationRow[];

    const groupedByDonor = new Map<
      string,
      {
        donorId: string;
        donorResponse: "PENDING" | "ACCEPTED" | "DECLINED";
        distanceKm: number | null;
        sentAt: string;
        respondedAt: string | null;
      }
    >();

    for (const row of rawNotifications) {
      const distanceNum =
        row.distance_km === null ? null : Number(row.distance_km);
      const existing = groupedByDonor.get(row.donor_id);
      if (!existing) {
        groupedByDonor.set(row.donor_id, {
          donorId: row.donor_id,
          donorResponse: row.donor_response,
          distanceKm: Number.isFinite(distanceNum) ? distanceNum : null,
          sentAt: row.sent_at,
          respondedAt: row.responded_at,
        });
        continue;
      }

      if (
        RESPONSE_PRIORITY[row.donor_response] >
        RESPONSE_PRIORITY[existing.donorResponse]
      ) {
        existing.donorResponse = row.donor_response;
      }
      if (row.responded_at && (!existing.respondedAt || row.responded_at > existing.respondedAt)) {
        existing.respondedAt = row.responded_at;
      }
      if (existing.distanceKm === null && Number.isFinite(distanceNum)) {
        existing.distanceKm = distanceNum;
      }
    }

    const donorIds = Array.from(groupedByDonor.keys());
    const donorInfoById = new Map<string, DonorSummaryRow>();
    if (donorIds.length > 0) {
      const { data: donorRows } = await adminSupabase
        .from("donors")
        .select("id, full_name, blood_group, phone")
        .in("id", donorIds);

      for (const donor of (donorRows ?? []) as DonorSummaryRow[]) {
        donorInfoById.set(donor.id, donor);
      }
    }

    let viewerDonor: { id: string; blood_group: string } | null = null;
    if (user) {
      const { data: selfDonor } = await adminSupabase
        .from("donors")
        .select("id, blood_group")
        .eq("id", user.id)
        .maybeSingle();
      viewerDonor = selfDonor;
    }

    const isRequester = isRequestCreator({
      requestId: parsedId.data,
      createdBy: reqRow.created_by,
      userId: user?.id ?? null,
      cookieStore,
    });

    const tokenNotification = validToken
      ? rawNotifications.find((n) => n.response_token === validToken) ?? null
      : null;

    const effectiveDonorId = user?.id ?? tokenNotification?.donor_id ?? null;
    const currentDonorGrouped = effectiveDonorId
      ? groupedByDonor.get(effectiveDonorId) ?? null
      : null;

    const isAcceptedDonor = currentDonorGrouped?.donorResponse === "ACCEPTED";
    const canViewRequesterContact = isRequester || isAcceptedDonor;

    const isCompatibleDonor = Boolean(
      viewerDonor &&
        isBloodGroup(viewerDonor.blood_group) &&
        isBloodGroup(reqRow.patient_blood_group) &&
        canDonateTo(viewerDonor.blood_group, reqRow.patient_blood_group)
    );

    const canRespond = Boolean(
      tokenNotification || (user && viewerDonor && (currentDonorGrouped || isCompatibleDonor))
    );

    let acceptedCount = 0;
    let declinedCount = 0;
    let pendingCount = 0;

    const responses = Array.from(groupedByDonor.values())
      .sort((a, b) => {
        const prioDiff =
          RESPONSE_PRIORITY[b.donorResponse] -
          RESPONSE_PRIORITY[a.donorResponse];
        if (prioDiff !== 0) return prioDiff;
        return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
      })
      .map((item) => {
        if (item.donorResponse === "ACCEPTED") acceptedCount += 1;
        else if (item.donorResponse === "DECLINED") declinedCount += 1;
        else pendingCount += 1;

        const donorInfo = donorInfoById.get(item.donorId);
        const revealDonorContact =
          isRequester && item.donorResponse === "ACCEPTED";

        return {
          donorId: item.donorId,
          donorName: revealDonorContact ? donorInfo?.full_name ?? "Verified Donor" : null,
          donorPhone: revealDonorContact ? donorInfo?.phone ?? null : null,
          donorBloodGroup: donorInfo?.blood_group ?? null,
          distanceKm: item.distanceKm,
          donorResponse: item.donorResponse,
          sentAt: item.sentAt,
          respondedAt: item.respondedAt,
          isCurrentUser: effectiveDonorId === item.donorId,
        };
      });

    const coords = parsePostGISPoint(reqRow.location);

    return NextResponse.json({
      request: {
        id: reqRow.id,
        hospital_name: reqRow.hospital_name,
        patient_blood_group: reqRow.patient_blood_group,
        units_needed: reqRow.units_needed,
        units_fulfilled: reqRow.units_fulfilled,
        urgency: reqRow.urgency,
        city: reqRow.city,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        search_radius_km: reqRow.search_radius_km,
        status: reqRow.status,
        created_at: reqRow.created_at,
        requester_name: canViewRequesterContact ? reqRow.requester_name : null,
        contact_phone: canViewRequesterContact ? reqRow.contact_phone : null,
      },
      stats: {
        matchedCount: groupedByDonor.size,
        acceptedCount,
        declinedCount,
        pendingCount,
      },
      responses,
      viewer: {
        isRequester,
        isAuthenticated: Boolean(user),
        hasDonorProfile: Boolean(viewerDonor),
        isCompatibleDonor,
        canRespond,
        currentDonorResponse: currentDonorGrouped?.donorResponse ?? null,
        hasValidToken: Boolean(tokenNotification),
      },
    });
  } catch (err) {
    console.error("[api/requests/[id] GET] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to load emergency request." },
      { status: 500 }
    );
  }
}
