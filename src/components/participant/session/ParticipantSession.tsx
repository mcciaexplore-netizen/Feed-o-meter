"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { participantApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { qk } from "@/lib/api/keys";
import { t } from "@/lib/i18n";
import { setParticipantToken } from "@/lib/participant/token";
import { useRealtime } from "@/lib/realtime/useRealtime";
import type { ParticipantSlide, ParticipantState } from "@/lib/schemas";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { LinkProblem } from "../LinkProblem";
import { PhoneMessage, PhoneShell } from "../PhoneShell";
import { AnswerInput, finishAnswer, initialAnswer, type AnswerValue } from "./answers";
import { PhoneResults } from "./PhoneResults";
import { QnaBoard } from "./QnaBoard";

const RESPONSE_TYPES = new Set([
  "multiple_choice",
  "word_cloud",
  "open_ended",
  "scales",
  "ranking",
  "hundred_points",
  "grid_2x2",
  "guess_number",
  "quick_form",
]);
const newSubmissionId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `s${Date.now()}${Math.random().toString(36).slice(2)}`;

export function ParticipantSession() {
  const { token, sessionId } = useParams<{ token: string; sessionId: string }>();
  // Keep the identity from the link before the first request goes out (runs once, in the browser).
  const [ready] = useState(() => {
    if (typeof window === "undefined") return false;
    setParticipantToken(token);
    return true;
  });
  const { state, error, online, refresh } = useRealtime(ready ? { kind: "participant", sessionId } : null);
  const me = useQuery({
    queryKey: qk.participantMe(token),
    queryFn: () => participantApi.me(token),
    enabled: ready,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const client = me.data?.program.show_client_logo
    ? { name: me.data.program.company_name, logo_url: me.data.program.company_logo_url }
    : null;
  const home = `/p/${token}`;

  if (error?.code.startsWith("TOKEN_")) return <LinkProblem code={error.code} />;
  if (!state) {
    if (error?.code === "SESSION_NOT_LIVE")
      return (
        <PhoneShell client={client}>
          <PhoneMessage title={t("session.waitingTitle")} body={t("session.waitingBody")} />
        </PhoneShell>
      );
    if (error && (error.code === "NOT_IN_PROGRAM" || error.code === "NOT_FOUND"))
      return (
        <PhoneShell client={client}>
          <PhoneMessage
            tone="warn"
            title={error.code === "NOT_FOUND" ? t("live.notFound") : t("live.notInProgram")}
            action={<HomeLink href={home} />}
          />
        </PhoneShell>
      );
    return (
      <PhoneShell client={client}>
        <div className="h-40 skeleton rounded-2xl" />
        {error && !error.isNetwork && <p className="mt-4 text-center text-ink-600">{error.userMessage}</p>}
      </PhoneShell>
    );
  }

  return (
    <PhoneShell client={client}>
      {!online && (
        <p role="status" className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
          {t("error.offline")}
        </p>
      )}
      <p className="mb-3 text-sm font-medium text-ink-500">{state.session.title}</p>
      <Screen state={state} sessionId={sessionId} home={home} onChanged={refresh} />
    </PhoneShell>
  );
}

function HomeLink({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex h-12 items-center rounded-xl bg-green-700 px-5 font-semibold text-white">
      {t("live.backHome")}
    </Link>
  );
}

function Screen({
  state,
  sessionId,
  home,
  onChanged,
}: {
  state: ParticipantState;
  sessionId: string;
  home: string;
  onChanged(): void;
}) {
  const s = state.session;
  if (s.status === "closed")
    return (
      <PhoneMessage
        title={t("session.endedTitle")}
        body={
          state.my_score && state.my_score.points > 0
            ? t("session.yourScore", { points: state.my_score.points })
            : undefined
        }
        action={<HomeLink href={home} />}
      />
    );
  // compare with the server clock, not the phone's (phone clocks are often wrong)
  const now = Date.parse(state.server_now);
  if (!s.is_open && s.opens_at && Date.parse(s.opens_at) > now)
    return (
      <PhoneMessage title={t("session.waitingTitle")} body={t("session.opensAt", { time: formatTime(s.opens_at) })} />
    );
  if (!s.is_open && s.closes_at && Date.parse(s.closes_at) <= now)
    return <PhoneMessage title={t("session.endedTitle")} action={<HomeLink href={home} />} />;
  if (s.pace_mode === "audience")
    return <PhoneMessage title={s.title} body={t("live.selfPacedSoon")} action={<HomeLink href={home} />} />;

  const slide = state.current_slide;
  if (!slide || slide.type === "join_instructions")
    return (
      <PhoneMessage title={t("live.youreIn", { name: state.participant.first_name })} body={t("live.watchScreen")} />
    );
  if (slide.type === "qna")
    return (
      <Question slide={slide}>
        <QnaBoard
          sessionId={sessionId}
          slide={slide}
          results={state.results?.type === "qna" ? state.results : null}
          locked={!!state.slide_state?.voting_locked}
          onChanged={onChanged}
        />
      </Question>
    );
  if (slide.type === "quiz_select" || slide.type === "quiz_type_answer")
    return <PhoneMessage title={t("session.lookAtScreen")} body={t("live.quizSoon")} />;
  if (!RESPONSE_TYPES.has(slide.type))
    return <PhoneMessage title={t("session.lookAtScreen")} body={slide.title || undefined} />;
  return <AnswerCard key={slide.id} state={state} slide={slide} sessionId={sessionId} onChanged={onChanged} />;
}

function Question({ slide, children }: { slide: ParticipantSlide; children: React.ReactNode }) {
  return (
    <article className="space-y-5">
      <header>
        <h1 className="font-heading text-2xl leading-snug font-bold text-navy-900">{slide.title}</h1>
        {slide.description && <p className="mt-1 whitespace-pre-line text-ink-600">{slide.description}</p>}
        {slide.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={slide.image_url} alt="" loading="lazy" className="mt-3 max-h-48 w-full rounded-xl object-cover" />
        )}
      </header>
      {children}
    </article>
  );
}

type Send =
  { kind: "idle" } | { kind: "sending" } | { kind: "retrying"; attempt: number } | { kind: "error"; message: string };

function AnswerCard({
  state,
  slide,
  sessionId,
  onChanged,
}: {
  state: ParticipantState;
  slide: ParticipantSlide;
  sessionId: string;
  onChanged(): void;
}) {
  const mine = state.my_responses.find((r) => r.slide_id === slide.id) ?? null;
  const locked = !!state.slide_state?.voting_locked;
  const canChange = (slide.settings as { allow_change_answer?: boolean }).allow_change_answer !== false;
  // "edit" only after "Change answer"; otherwise a saved answer (even one sent from another device) shows as saved
  const [mode, setMode] = useState<"auto" | "edit">("auto");
  const editing = !mine || mode === "edit";
  const [value, setValue] = useState<AnswerValue>(() => (mine ? (mine.answer as AnswerValue) : initialAnswer(slide)));
  const [send, setSend] = useState<Send>({ kind: "idle" });
  const [problem, setProblem] = useState<string | null>(null);
  const subId = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const ref = timer;
    return () => {
      if (ref.current) clearTimeout(ref.current);
    };
  }, []);

  async function attempt(answer: AnswerValue, n: number) {
    setSend(n === 0 ? { kind: "sending" } : { kind: "retrying", attempt: n });
    try {
      await participantApi.submit(sessionId, {
        slide_id: slide.id,
        answer: answer as never,
        client_submission_id: subId.current!,
      });
      setSend({ kind: "idle" });
      setMode("auto");
      onChanged();
    } catch (e) {
      if (isApiError(e) && e.isNetwork) {
        // keep the answer and try again with the same submission id (never counted twice)
        setSend({ kind: "retrying", attempt: n + 1 });
        timer.current = setTimeout(() => void attempt(answer, n + 1), Math.min(15_000, 2000 * 2 ** Math.min(n, 3)));
      } else {
        setSend({ kind: "error", message: isApiError(e) ? e.userMessage : t("error.generic") });
      }
    }
  }

  function submit() {
    const done = finishAnswer(slide, value);
    if ("problem" in done) return setProblem(done.problem);
    setProblem(null);
    subId.current = newSubmissionId();
    void attempt(done.answer, 0);
  }

  const results = state.results && state.results.slide_id === slide.id ? state.results : null;

  if (!editing && mine)
    return (
      <Question slide={slide}>
        <p
          role="status"
          className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800 ring-1 ring-green-200"
        >
          ✓ {t("answer.thanks")}
        </p>
        {mine.moderation_status === "pending" && <p className="text-sm text-ink-600">{t("answer.pendingApproval")}</p>}
        {results ? (
          <section>
            <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-500 uppercase">{t("answer.results")}</h2>
            <PhoneResults results={results} />
          </section>
        ) : (
          <p className="text-sm text-ink-600">{t("answer.resultsHidden")}</p>
        )}
        {canChange && !locked && (
          <Button
            variant="secondary"
            size="lg"
            block
            onClick={() => {
              setValue(mine.answer as AnswerValue);
              setMode("edit");
            }}
          >
            {t("answer.change")}
          </Button>
        )}
      </Question>
    );

  if (locked)
    return (
      <Question slide={slide}>
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900 ring-1 ring-amber-200">{t("answer.locked")}</p>
        {results && <PhoneResults results={results} />}
      </Question>
    );

  return (
    <Question slide={slide}>
      <AnswerInput
        slide={slide}
        value={value}
        onChange={(v) => {
          setValue(v);
          setProblem(null);
        }}
      />
      {problem && (
        <p role="alert" className="text-danger-700">
          {problem}
        </p>
      )}
      {send.kind === "error" && (
        <p role="alert" className="text-danger-700">
          {send.message}
        </p>
      )}
      {send.kind === "retrying" && (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          {t("answer.notSent")}
        </p>
      )}
      <div className="sticky bottom-0 -mx-4 bg-ink-50/95 px-4 pt-2 pb-4 backdrop-blur">
        <Button
          size="lg"
          block
          onClick={submit}
          loading={send.kind === "sending"}
          disabled={send.kind === "retrying"}
          className={cn(send.kind === "retrying" && "opacity-70")}
        >
          {send.kind === "sending" ? t("answer.sending") : t("answer.submit")}
        </Button>
        {mine && (
          <button
            type="button"
            className="mt-2 w-full py-2 text-sm text-ink-600 underline"
            onClick={() => setMode("auto")}
          >
            {t("answer.keep")}
          </button>
        )}
      </div>
    </Question>
  );
}
