"use client";

/**
 * The page behind an emailed feedback link:  /{event_id}/{participant_id}?token={token}
 * 1. read event_id, participant_id and token from the URL
 * 2. call the Development Team's validate API (API 1) before anything else
 * 3. only if it says the link is good, show the questions. Otherwise show the matching message.
 * The token is the credential: event_id and participant_id alone prove nothing. The token is never shown, never put in
 * a log, and is sent unchanged in both API calls.
 */
import { notFound, useParams, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { eventFeedbackApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { validateFeedbackLink, type LinkParams } from "@/lib/api/devteam";
import { t } from "@/lib/i18n";
import type { EventFeedbackForm } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { PhoneMessage, PhoneShell } from "@/components/participant/PhoneShell";
import { FeedbackForm, type FormDone } from "./FeedbackForm";

type Opened =
  | { kind: "ready"; form: EventFeedbackForm }
  | { kind: "completed" | "invalid" | "expired" | "bad_request" | "network" | "error" | "no_form" };

/** Steps 2 and 3. The questions are fetched at the same time, but are only used if the link is accepted. */
async function openLink(link: LinkParams): Promise<Opened> {
  const [checked, formResult] = await Promise.all([
    validateFeedbackLink(link),
    eventFeedbackApi.form(link.eventId).then(
      (form) => ({ ok: true as const, form }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
  ]);
  switch (checked.kind) {
    case "valid":
      if (formResult.ok) return { kind: "ready", form: formResult.form };
      if (isApiError(formResult.error, "NOT_FOUND")) return { kind: "no_form" };
      return { kind: isApiError(formResult.error) && formResult.error.isNetwork ? "network" : "error" };
    case "completed":
    case "invalid":
    case "expired":
    case "bad_request":
    case "network":
    case "error":
      return { kind: checked.kind };
  }
}

/**
 * One check per page load. React can mount a component twice in development, and a second check would count as
 * a second "open" on the Development Team's side. Pressing "Try again" asks again on purpose.
 */
const checks = new Map<string, Promise<Opened>>();
const keyOf = (l: LinkParams) => `${l.eventId}:${l.participantId}:${l.token}`;
function openLinkOnce(link: LinkParams): Promise<Opened> {
  const key = keyOf(link);
  let p = checks.get(key);
  if (!p) {
    p = openLink(link);
    checks.set(key, p);
  }
  return p;
}

export function FeedbackLinkPage() {
  const params = useParams<{ eventId: string; participantId: string }>();
  const token = useSearchParams().get("token")?.trim() ?? "";
  if (!/^\d{1,12}$/.test(params.eventId) || !/^\d{1,12}$/.test(params.participantId)) notFound();
  const eventId = Number(params.eventId);
  const participantId = Number(params.participantId);
  const link = useMemo<LinkParams | null>(
    () => (token ? { eventId, participantId, token } : null),
    [eventId, participantId, token],
  );
  const [done, setDone] = useState<FormDone | null>(null);

  const opened = useQuery({
    // the token is deliberately not part of the key
    queryKey: ["feedback-link", eventId, participantId],
    queryFn: () => openLinkOnce(link!),
    enabled: !!link,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (!link) return <Notice kind="incomplete" />;
  if (done) return <Notice kind={done.kind} />;
  if (opened.isPending)
    return (
      <PhoneShell>
        <div role="status" aria-live="polite" className="space-y-3">
          <p className="text-center text-ink-600">{t("feedback.checking")}</p>
          <div className="h-40 skeleton rounded-2xl" />
        </div>
      </PhoneShell>
    );
  const result = opened.data ?? { kind: "error" as const };
  if (result.kind === "ready")
    return (
      <PhoneShell>
        <FeedbackForm form={result.form} link={link} onDone={setDone} />
      </PhoneShell>
    );
  return (
    <Notice
      kind={result.kind}
      onRetry={() => {
        checks.delete(keyOf(link));
        void opened.refetch();
      }}
    />
  );
}

type NoticeKind = Exclude<Opened["kind"], "ready"> | FormDone["kind"] | "incomplete";

function Notice({ kind, onRetry }: { kind: NoticeKind; onRetry?: () => void }) {
  const retry = onRetry && (
    <Button size="lg" onClick={onRetry}>
      {t("feedback.try")}
    </Button>
  );
  return (
    <PhoneShell>
      {kind === "saved" ? (
        <PhoneMessage tone="success" title={t("feedback.thanks")} body={t("feedback.thanksBody")} />
      ) : kind === "completed" ? (
        <PhoneMessage tone="success" title={t("feedback.completedTitle")} />
      ) : kind === "expired" ? (
        <PhoneMessage tone="warn" title={t("feedback.expiredTitle")} body={t("feedback.expiredBody")} />
      ) : kind === "invalid" ? (
        <PhoneMessage tone="warn" title={t("feedback.invalidTitle")} body={t("feedback.invalidBody")} />
      ) : kind === "incomplete" ? (
        <PhoneMessage tone="warn" title={t("feedback.incompleteTitle")} body={t("feedback.incompleteBody")} />
      ) : kind === "bad_request" ? (
        <PhoneMessage tone="warn" title={t("feedback.badRequestTitle")} body={t("feedback.badRequestBody")} />
      ) : kind === "network" ? (
        <PhoneMessage tone="warn" title={t("feedback.networkTitle")} body={t("feedback.networkBody")} action={retry} />
      ) : kind === "no_form" ? (
        <PhoneMessage tone="warn" title={t("feedback.noFormTitle")} body={t("feedback.noFormBody")} />
      ) : (
        <PhoneMessage tone="warn" title={t("feedback.errorTitle")} body={t("feedback.errorBody")} action={retry} />
      )}
    </PhoneShell>
  );
}
