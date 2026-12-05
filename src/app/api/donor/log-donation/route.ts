import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { logDonationSchema } from "@/lib/validations/donor";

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

  const parsed = logDonationSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    return NextResponse.json(
      {
        error: fieldErrors.donated_at?.[0] || "Invalid donation date.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const { data: donor, error: donorLookupError } = await supabase
    .from("donors")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (donorLookupError || !donor) {
    return NextResponse.json(
      { error: "Complete donor registration before logging a donation." },
      { status: 404 }
    );
  }

  const adminSupabase = createAdminClient();
  const { error: insertError } = await adminSupabase
    .from("donation_logs")
    .insert({
      donor_id: user.id,
      donated_at: parsed.data.donated_at,
      verified_by_hospital: false,
    });

  if (insertError) {
    return NextResponse.json(
      { error: insertError.message || "Failed to log donation." },
      { status: 500 }
    );
  }

  const { data: updatedDonor } = await supabase
    .from("donors")
    .select("last_donation_date")
    .eq("id", user.id)
    .maybeSingle();

  revalidatePath("/dashboard");
  revalidatePath("/register-donor");

  return NextResponse.json(
    {
      success: true,
      donated_at: parsed.data.donated_at,
      last_donation_date:
        updatedDonor?.last_donation_date ?? parsed.data.donated_at,
    },
    { status: 201 }
  );
}
