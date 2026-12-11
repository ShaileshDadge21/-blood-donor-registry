import { Suspense } from "react";
import { RequestTrackerClient } from "@/components/RequestTrackerClient";

function RequestTrackerSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading emergency request">
      <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-6" />
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-6" />
      </div>
    </div>
  );
}

async function RequestTrackerBoundary({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RequestTrackerClient requestId={id} />;
}

export default function RequestDetailPage(props: PageProps<"/requests/[id]">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Suspense fallback={<RequestTrackerSkeleton />}>
        <RequestTrackerBoundary params={props.params} />
      </Suspense>
    </div>
  );
}
