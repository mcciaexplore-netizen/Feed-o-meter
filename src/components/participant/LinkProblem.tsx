import Link from "next/link";
import { t } from "@/lib/i18n";
import { PhoneMessage, PhoneShell } from "./PhoneShell";

/** Friendly page for an invalid, expired or revoked token, with the join code route. */
export function LinkProblem({ code }: { code: string }) {
  const title =
    code === "TOKEN_EXPIRED"
      ? t("link.expiredTitle")
      : code === "TOKEN_REVOKED"
        ? t("link.revokedTitle")
        : t("link.invalidTitle");
  return (
    <PhoneShell>
      <PhoneMessage
        tone="warn"
        title={title}
        body={t("link.invalidBody")}
        action={
          <Link
            href="/join"
            className="inline-flex h-13 w-full items-center justify-center rounded-xl bg-green-700 px-6 text-lg font-semibold text-white"
          >
            {t("link.useCode")}
          </Link>
        }
      />
    </PhoneShell>
  );
}
