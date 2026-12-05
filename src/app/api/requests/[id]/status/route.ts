import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { updateRequestStatusSchema } from "@/lib/validations/request";
import { isRequestCreator } from "@/app/api/requests/_lib/request-auth";

const uuidSchema = z.uuid();

export async function PATCH(
  request: Request,
  context: RouteContext<"/api/requests/[id]/status">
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

    const parsedBody = updateRequestStatusSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message ||
            "Invalid emergency request status.",
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const cookieStore = await cookies();

    const adminSupabase = createAdminClient();
    const { data: reqRow, error: lookupError } = await adminSupabase
      .from("emergency_requests")
      .select("id, created_by")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json(
        { error: lookupError.message || "Failed to look up request." },
        { status: 500 }
      );
    }

    if (!reqRow) {
      return NextResponse.json(
        { error: "Emergency request not found." },
        { status: 404 }
      );
    }

    const authorized = isRequestCreator({
      requestId: parsedId.data,
      createdBy: reqRow.created_by,
      userId: user?.id ?? null,
      cookieStore,
    });

    if (!authorized) {
      return NextResponse.json(
        { error: "Only the request creator can update its status." },
        { status: 403 }
      );
    }

    const { error: updateError } = await adminSupabase
      .from("emergency_requests")
      .update({ status: parsedBody.data.status })
      .eq("id", parsedId.data);

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message || "Failed to update request status." },
        { status: 500 }
      );
    }

    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath(`/requests/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      status: parsedBody.data.status,
    });
  } catch (err) {
    console.error("[api/requests/[id]/status PATCH] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to update request status." },
      { status: 500 }
    );
  }
}
