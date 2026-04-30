import { Suspense } from "react";
import AnalyzeClient from "./AnalyzeClient";

export const dynamic = "force-dynamic";

export default function AnalyzePage() {
  return (
    <main className="relative min-h-screen">
      <Suspense fallback={<LoadingShell />}>
        <AnalyzeClient />
      </Suspense>
    </main>
  );
}

function LoadingShell() {
  return (
    <div className="max-w-7xl mx-auto px-6 py-16">
      <div className="h-10 w-2/3 shimmer rounded-xl" />
      <div className="mt-6 grid lg:grid-cols-[1fr_360px] gap-6">
        <div className="aspect-[16/10] shimmer rounded-2xl" />
        <div className="space-y-4">
          <div className="h-32 shimmer rounded-2xl" />
          <div className="h-44 shimmer rounded-2xl" />
          <div className="h-44 shimmer rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
