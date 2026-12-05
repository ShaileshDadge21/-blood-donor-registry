import { Siren } from "lucide-react";
import { EmergencyRequestForm } from "@/components/EmergencyRequestForm";

export default function RequestBloodPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-sm shadow-red-600/20">
          <Siren className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Emergency Blood Request
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit patient blood requirements to immediately notify eligible
            compatible donors within your hospital&apos;s radius via email and
            browser push alerts.
          </p>
        </div>
      </div>

      <EmergencyRequestForm />
    </div>
  );
}
