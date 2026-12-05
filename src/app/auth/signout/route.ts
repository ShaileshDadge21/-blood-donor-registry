import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs out the active Supabase session and redirects back to /.
 * Returns 303 See Other so the browser follows the redirect with GET /.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  revalidatePath("/", "layout");

  return NextResponse.redirect(new URL("/", request.url), {
    status: 303,
  });
}
