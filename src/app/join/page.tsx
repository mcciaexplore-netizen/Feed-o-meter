import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinForm } from "@/components/participant/JoinForm";
import { PhoneShell } from "@/components/participant/PhoneShell";

export const metadata: Metadata = { title: "Join a session" };

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <PhoneShell>
          <div className="h-80 skeleton rounded-2xl" />
        </PhoneShell>
      }
    >
      <JoinForm />
    </Suspense>
  );
}
