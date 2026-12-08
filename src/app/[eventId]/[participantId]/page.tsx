import type { Metadata } from "next";
import { Suspense } from "react";
import { FeedbackLinkPage } from "@/components/feedback/FeedbackLinkPage";
import { PhoneShell } from "@/components/participant/PhoneShell";

/**
 * The emailed feedback link: /{event_id}/{participant_id}?token={token}  (see docs/DEVTEAM-INTEGRATION.md).
 * The token is a credential, so the page is never indexed and sends no referrer to other sites.
 */
export const metadata: Metadata = {
  title: "Your feedback",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function FeedbackPage() {
  return (
    <Suspense
      fallback={
        <PhoneShell>
          <div className="h-40 skeleton rounded-2xl" />
        </PhoneShell>
      }
    >
      <FeedbackLinkPage />
    </Suspense>
  );
}
