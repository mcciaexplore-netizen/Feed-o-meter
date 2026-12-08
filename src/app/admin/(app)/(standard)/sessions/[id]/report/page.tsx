import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionReportPage } from "@/components/reports/SessionReportPage";
import { Skeleton } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Session report" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-1/2" />}>
      <SessionReportPage />
    </Suspense>
  );
}
