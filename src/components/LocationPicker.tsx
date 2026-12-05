"use client";

import dynamic from "next/dynamic";
import type { LocationPickerMapProps } from "@/components/LocationPickerMap";

function LocationPickerSkeleton() {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading map">
      <div className="flex items-center justify-between gap-2">
        <div className="h-9 w-44 animate-pulse rounded-xl bg-slate-100" />
        <div className="h-7 w-36 animate-pulse rounded-lg bg-slate-100" />
      </div>
      <div className="h-[320px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
    </div>
  );
}

const DynamicLocationPickerMap = dynamic(
  () => import("@/components/LocationPickerMap"),
  {
    ssr: false,
    loading: () => <LocationPickerSkeleton />,
  }
);

export function LocationPicker(props: LocationPickerMapProps) {
  return <DynamicLocationPickerMap {...props} />;
}

export { LocationPicker as LocationPickerDynamic };
