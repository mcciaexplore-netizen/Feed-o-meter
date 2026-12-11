import type { Metadata } from "next";
import { Suspense } from "react";
import { PhoneShell } from "@/components/participant/PhoneShell";
import { UseYourLink } from "@/components/participant/UseYourLink";

export const metadata: Metadata = { title: "Use your personal link" };

/** No form here any more: participants get in with their personal link. */
export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <PhoneShell>
          <div className="h-40 skeleton rounded-2xl" />
        </PhoneShell>
      }
    >
      <UseYourLink />
    </Suspense>
  );
}
