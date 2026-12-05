import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { donorProfileSchema } from "@/lib/validations/donor";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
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

  const parsed = donorProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please check the highlighted form fields.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400 }
    );
  }

  const {
    full_name,
    blood_group,
    phone,
    city,
    lat,
    lng,
    last_donation_date,
    is_available,
  } = parsed.data;

  const { error: rpcError } = await supabase.rpc("upsert_donor_profile", {
    p_full_name: full_name,
    p_blood_group: blood_group,
    p_phone: phone,
    p_email: user.email ?? "",
    p_city: city,
    p_lat: lat,
    p_lng: lng,
    p_last_donation_date: last_donation_date,
    p_is_available: is_available,
  });

  if (rpcError) {
    return NextResponse.json(
      { error: rpcError.message || "Failed to save donor profile." },
      { status: 500 }
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/register-donor");

  return NextResponse.json({ success: true });
}
