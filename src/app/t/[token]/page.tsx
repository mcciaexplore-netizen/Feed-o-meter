import type { Metadata } from "next";
import { Suspense } from "react";
import { TrainerViewPage } from "@/components/reports/TrainerViewPage";
import { Skeleton } from "@/components/ui/Card";

// Read-only trainer link: nothing here is indexed or cached, and the token never goes in a query string.
export const metadata: Metadata = { title: "Your feedback scores", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-10 w-1/2" />}>
      <TrainerViewPage />
    </Suspense>
  );
}
