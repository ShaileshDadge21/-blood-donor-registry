import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Droplet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { parsePostGISPoint } from "@/lib/geo";
import { BLOOD_GROUPS, type BloodGroup } from "@/lib/blood";
import {
  DonorRegistrationForm,
  type DonorRegistrationInitialData,
} from "@/components/DonorRegistrationForm";

function isBloodGroup(value: unknown): value is BloodGroup {
  return typeof value === "string" && (BLOOD_GROUPS as readonly string[]).includes(value);
}

function RegisterDonorSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading registration form">
      <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}

async function RegisterDonorContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/register-donor");
  }

  const { data: donor } = await supabase
    .from("donors")
    .select(
      "full_name, blood_group, phone, email, city, location, last_donation_date, is_available"
    )
    .eq("id", user.id)
    .maybeSingle();

  const coords = parsePostGISPoint(donor?.location);

  const initialData: DonorRegistrationInitialData = {
    fullName: donor?.full_name ?? "",
    bloodGroup: isBloodGroup(donor?.blood_group) ? donor.blood_group : "",
    phone: donor?.phone ?? "",
    email: donor?.email ?? user.email ?? "",
    city: donor?.city ?? "",
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
    lastDonationDate: donor?.last_donation_date ?? "",
    isAvailable: donor?.is_available ?? true,
    hasExistingProfile: Boolean(donor),
  };

  return <DonorRegistrationForm initialData={initialData} />;
}

export default function RegisterDonorPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-sm shadow-red-600/20">
          <Droplet className="h-5 w-5 fill-white/20" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Donor Profile &amp; Location
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Keep your blood group, availability, and location up to date so nearby
            hospitals can reach you during urgent shortages.
          </p>
        </div>
      </div>

      <Suspense fallback={<RegisterDonorSkeleton />}>
        <RegisterDonorContent />
      </Suspense>
    </div>
  );
}
