import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { pushSubscriptionSchema } from "@/lib/validations/donor";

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

  const parsed = pushSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid Web Push subscription payload.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400 }
    );
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from("donors")
    .update({
      push_subscription: parsed.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return NextResponse.json(
      { error: updateError.message || "Failed to save push subscription." },
      { status: 500 }
    );
  }

  if (!updatedRow) {
    return NextResponse.json(
      { error: "Complete donor registration before enabling push alerts." },
      { status: 404 }
    );
  }

  revalidatePath("/dashboard");

  return NextResponse.json({ success: true });
}

export async function DELETE() {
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

  const { error: updateError } = await supabase
    .from("donors")
    .update({
      push_subscription: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return NextResponse.json(
      { error: updateError.message || "Failed to disable push notifications." },
      { status: 500 }
    );
  }

  revalidatePath("/dashboard");

  return NextResponse.json({ success: true });
}
