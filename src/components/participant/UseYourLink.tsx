"use client";

import { useSearchParams } from "next/navigation";
import { t } from "@/lib/i18n";
import { PhoneMessage, PhoneShell } from "./PhoneShell";

/**
 * What /join shows now. Every participant has a personal link (made by the registration system and sent by WhatsApp or
 * email), so nobody types a code, a mobile number and a name any more. This page only tells people to use their link,
 * so an old QR code or a typed address does not end in an error.
 */
export function UseYourLink() {
  const reported = useSearchParams().get("reported");
  return (
    <PhoneShell>
      {reported && (
        <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-green-800 ring-1 ring-green-200">
          {t("home.notYouDone")}
        </p>
      )}
      <PhoneMessage tone="warn" title={t("join.useLinkTitle")} body={t("join.useLinkBody")} />
    </PhoneShell>
  );
}
