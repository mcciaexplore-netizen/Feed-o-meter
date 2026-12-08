import type { Metadata } from "next";
import { Suspense } from "react";
import { TrainerReportPage } from "@/components/reports/TrainerReportPage";
import { Skeleton } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Trainer report" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-1/2" />}>
      <TrainerReportPage />
    </Suspense>
  );
}
