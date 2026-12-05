"use client";

import dynamic from "next/dynamic";
import type { ReadOnlyRequestMapProps } from "@/components/ReadOnlyRequestMapMap";

function ReadOnlyMapSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading hospital map"
      className="h-[260px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-100"
    />
  );
}

const DynamicReadOnlyMap = dynamic(
  () => import("@/components/ReadOnlyRequestMapMap"),
  {
    ssr: false,
    loading: () => <ReadOnlyMapSkeleton />,
  }
);

export function ReadOnlyRequestMap(props: ReadOnlyRequestMapProps) {
  return <DynamicReadOnlyMap {...props} />;
}
