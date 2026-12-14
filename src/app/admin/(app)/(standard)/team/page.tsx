import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamPage } from "@/components/admin/TeamPage";
import { Skeleton } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Settings" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-1/2" />}>
      <TeamPage />
    </Suspense>
  );
}
