import type { Metadata } from "next";
import { Suspense } from "react";
import { EventScreenControl } from "@/components/present/EventScreenControl";

export const metadata: Metadata = { title: "Feedback screen: presenter" };
export const instant = false; // signed-in, client-rendered screen

export default function Page() {
  return (
    <Suspense fallback={null}>
      <EventScreenControl />
    </Suspense>
  );
}
