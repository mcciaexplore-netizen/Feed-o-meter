import type { Metadata } from "next";
import { Suspense } from "react";
import { EventScreenProjector } from "@/components/present/EventScreenProjector";

export const metadata: Metadata = { title: "Feedback screen" };
export const instant = false; // signed-in, client-rendered screen

export default function Page() {
  return (
    <Suspense fallback={null}>
      <EventScreenProjector />
    </Suspense>
  );
}
