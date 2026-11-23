import type { Metadata } from "next";
import { Suspense } from "react";
import { DeckEditor } from "@/components/editor/DeckEditor";
import { Skeleton } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Edit slides" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-1/2" />}>
      <DeckEditor />
    </Suspense>
  );
}
