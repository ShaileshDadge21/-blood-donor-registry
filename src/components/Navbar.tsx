import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { NavbarClient } from "@/components/NavbarClient";

async function NavbarSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <NavbarClient userEmail={user?.email ?? null} />;
}

export function Navbar() {
  return (
    <Suspense fallback={<NavbarClient userEmail={null} isSessionLoading />}>
      <NavbarSession />
    </Suspense>
  );
}
