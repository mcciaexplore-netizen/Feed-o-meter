import type { Metadata } from "next";
import { Suspense } from "react";
import { ParticipantSession } from "@/components/participant/session/ParticipantSession";
import { PhoneShell } from "@/components/participant/PhoneShell";

export const metadata: Metadata = { title: "Session" };

export default function Page() {
  return (
    <Suspense
      fallback={
        <PhoneShell>
          <div className="h-40 skeleton rounded-2xl" />
        </PhoneShell>
      }
    >
      <ParticipantSession />
    </Suspense>
  );
}
