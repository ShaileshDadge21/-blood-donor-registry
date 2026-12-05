import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

function AuthCardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading authentication form"
      className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
    >
      <div className="mx-auto mb-4 h-12 w-12 animate-pulse rounded-xl bg-slate-100" />
      <div className="mx-auto mb-2 h-7 w-48 animate-pulse rounded-md bg-slate-100" />
      <div className="mx-auto mb-6 h-4 w-64 animate-pulse rounded-md bg-slate-100" />
      <div className="space-y-4">
        <div className="h-11 w-full animate-pulse rounded-xl bg-slate-100" />
        <div className="h-11 w-full animate-pulse rounded-xl bg-slate-100" />
        <div className="h-11 w-full animate-pulse rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}

export function AuthPageShell({ mode }: { mode: "login" | "signup" }) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <Suspense fallback={<AuthCardSkeleton />}>
        <AuthForm mode={mode} />
      </Suspense>
    </div>
  );
}
