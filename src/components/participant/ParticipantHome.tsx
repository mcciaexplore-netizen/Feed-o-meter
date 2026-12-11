"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/api/keys";
import { participantApi } from "@/lib/api";
import { ApiError, isApiError } from "@/lib/api/errors";
import { t } from "@/lib/i18n";
import { sessionToOpen } from "@/lib/participant/landing";
import { clearParticipantToken, setParticipantToken } from "@/lib/participant/token";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { PhoneMessage, PhoneShell } from "./PhoneShell";
import { LinkProblem } from "./LinkProblem";

export function ParticipantHome() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [notYou, setNotYou] = useState(false);
  const [reporting, setReporting] = useState(false);
  const q = useQuery({
    queryKey: qk.participantMe(token),
    queryFn: () => participantApi.me(token),
    retry: (n, e) => isApiError(e) && e.isNetwork && n < 3,
  });
  const me = q.data ?? null;
  const error = q.error ? (isApiError(q.error) ? q.error : new ApiError("INTERNAL_ERROR", "Error", 500)) : null;

  // Remember the token, and go straight to the questions (see src/lib/participant/landing.ts for the rules).
  const target = me ? sessionToOpen(me.sessions) : null;
  useEffect(() => {
    if (!me) return;
    setParticipantToken(token);
    if (target) router.replace(`/p/${token}/s/${target}`);
  }, [me, token, target, router]);
  const load = () => void q.refetch();

  async function reportWrongPerson() {
    setReporting(true);
    try {
      await participantApi.reportWrongPerson({}, token);
    } catch {
      /* the person still sees the thank-you page below */
    }
    clearParticipantToken();
    router.replace("/join?reported=1");
  }

  if (error && error.code.startsWith("TOKEN_")) return <LinkProblem code={error.code} />;

  if (error)
    return (
      <PhoneShell>
        <PhoneMessage
          title={t("error.generic")}
          body={error.userMessage}
          action={<Button onClick={load}>{t("action.retry")}</Button>}
        />
      </PhoneShell>
    );

  // while the link is being read, and while it hands the person on to the questions, show a short waiting screen
  if (!me || target)
    return (
      <PhoneShell>
        <div role="status" aria-live="polite" className="space-y-3">
          <p className="text-center text-ink-600">{t("home.opening")}</p>
          <div className="h-28 skeleton rounded-2xl" />
          <div className="h-16 skeleton rounded-2xl" />
        </div>
      </PhoneShell>
    );

  const open = me.sessions.filter((s) => s.is_open);
  const other = me.sessions.filter((s) => !s.is_open);

  return (
    <PhoneShell
      client={
        me.program.show_client_logo ? { name: me.program.company_name, logo_url: me.program.company_logo_url } : null
      }
    >
      <section className="rounded-2xl bg-navy-900 p-6 text-white">
        <h1 className="text-3xl font-bold">{t("home.greeting", { name: me.participant.first_name })}</h1>
        <p className="mt-2 text-lg text-navy-100">{me.program.title}</p>
        <p className="text-navy-300">{me.program.company_name}</p>
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-semibold tracking-wide text-ink-500 uppercase">{t("home.openSessions")}</h2>
        {open.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white p-5 text-ink-600 shadow-(--shadow-card)">{t("home.noSessions")}</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {open.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/p/${token}/s/${s.id}`}
                  className="flex min-h-16 items-center justify-between rounded-2xl bg-white px-5 py-4 shadow-(--shadow-card) ring-2 ring-brand-500"
                >
                  <span className="text-lg font-semibold text-navy-900">{s.title}</span>
                  <span className="font-semibold text-brand-600">
                    {s.completed ? t("home.completed") : t("home.open")} →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {other.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold tracking-wide text-ink-500 uppercase">{t("home.otherSessions")}</h2>
          <ul className="mt-2 space-y-2">
            {other.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-ink-700 shadow-(--shadow-card)"
              >
                <span>{s.title}</span>
                <span className="text-sm text-ink-500">
                  {s.my_points !== null
                    ? t("home.points", { points: s.my_points })
                    : s.completed
                      ? t("home.completed")
                      : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-auto pt-10 text-center">
        <button
          type="button"
          onClick={() => setNotYou(true)}
          className="p-2 text-sm font-medium text-ink-600 underline underline-offset-2"
        >
          {t("home.notYou")} {me.participant.full_name}?
        </button>
      </div>

      <Dialog
        open={notYou}
        onClose={() => setNotYou(false)}
        title={t("home.notYouTitle")}
        description={t("home.notYouBody")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setNotYou(false)}>
              Cancel
            </Button>
            <Button onClick={() => void reportWrongPerson()} loading={reporting}>
              {t("home.notYouConfirm")}
            </Button>
          </>
        }
      />
    </PhoneShell>
  );
}
