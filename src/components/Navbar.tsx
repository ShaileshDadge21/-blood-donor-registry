import { Suspense } from "react";
import Link from "next/link";
import { Droplet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { NavbarClient } from "@/components/NavbarClient";

function NavbarFallback() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 rounded-lg"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white shadow-sm shadow-red-600/20">
            <Droplet className="h-5 w-5 fill-white/20" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-slate-900">
              PulseLine
            </span>
            <span className="text-[11px] font-medium tracking-wide text-slate-500">
              Blood Donor Registry
            </span>
          </span>
        </Link>
        <div
          aria-hidden="true"
          className="h-9 w-44 animate-pulse rounded-lg bg-slate-100"
        />
      </div>
    </header>
  );
}

async function NavbarSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <NavbarClient userEmail={user?.email ?? null} />;
}

export function Navbar() {
  return (
    <Suspense fallback={<NavbarFallback />}>
      <NavbarSession />
    </Suspense>
  );
}