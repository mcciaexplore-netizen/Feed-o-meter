import type { Metadata } from "next";
import { Suspense } from "react";
import { CompanyReportPage } from "@/components/reports/CompanyReportPage";
import { Skeleton } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Company report" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-1/2" />}>
      <CompanyReportPage />
    </Suspense>
  );
}
