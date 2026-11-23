import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantHome } from "@/components/participant/ParticipantHome";
import { PhoneShell } from "@/components/participant/PhoneShell";

export const metadata: Metadata = { title: "Your sessions" };

export default function ParticipantHomePage() {
  return (
    <Suspense
      fallback={
        <PhoneShell>
          <div className="h-28 skeleton rounded-2xl" />
        </PhoneShell>
      }
    >
      <ParticipantHome />
    </Suspense>
  );
}
