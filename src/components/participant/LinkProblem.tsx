import { t } from "@/lib/i18n";
import { PhoneMessage, PhoneShell } from "./PhoneShell";

/** Friendly page for an invalid, expired or revoked personal link. There is no form to fall back on. */
export function LinkProblem({ code }: { code: string }) {
  const title =
    code === "TOKEN_EXPIRED"
      ? t("link.expiredTitle")
      : code === "TOKEN_REVOKED"
        ? t("link.revokedTitle")
        : t("link.invalidTitle");
  return (
    <PhoneShell>
      <PhoneMessage tone="warn" title={title} body={t("link.invalidBody")} />
    </PhoneShell>
  );
}
