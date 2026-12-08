"use client";

/**
 * Quiz on the phone (presenter-paced). The server decides everything: the timer, whether the answer was right and the points.
 * This screen only shows the countdown (on the server clock), sends the answer once, and shows the result the server
 * returns after the timer has ended. The submit reply never says whether the answer was right.
 */
import { useEffect, useRef, useState } from "react";
import { participantApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { t } from "@/lib/i18n";
import { newSubmissionId } from "@/lib/participant/submission";
import { serverNow } from "@/lib/realtime/clock";
import { useCountdown } from "@/lib/realtime/useCountdown";
import type { ParticipantSlide, ParticipantState, QuizOutcome } from "@/lib/schemas";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { QUIZ_COLOR_CLASSES, QuizShape, type QuizColor, type QuizShapeName } from "@/components/slides/QuizShape";
import { PhoneMessage } from "../PhoneShell";

const limitOf = (slide: ParticipantSlide) => slide.time_limit_sec ?? (slide.type === "quiz_type_answer" ? 30 : 20);
const GRACE_MS = 1000;

export function QuizScreen({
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
  const st = state.slide_state;
  const status = st?.quiz_status ?? "not_started";
  const outcome = state.quiz_outcome?.slide_id === slide.id ? state.quiz_outcome : null;

  if (status === "ended")
    return outcome ? (
      <QuizResult outcome={outcome} slide={slide} />
    ) : (
      <PhoneMessage title={t("quiz.timeUp")} body={t("live.waitingNext")} />
    );
  if (status === "not_started" || !st?.quiz_ends_at)
    return <PhoneMessage title={t("quiz.getReady")} body={t("quiz.getReadyBody")} />;
  const mine = state.my_responses.find((r) => r.slide_id === slide.id) ?? null;
  return (
    <QuizRunning
      key={`${slide.id}:${st.quiz_started_at}`}
      slide={slide}
      sessionId={sessionId}
      endsAt={st.quiz_ends_at}
      savedAnswer={mine?.answer as { option_ids?: string[]; text?: string } | undefined}
      onChanged={onChanged}
    />
  );
}

type Send = { kind: "idle" } | { kind: "sending" } | { kind: "retrying" } | { kind: "error"; message: string };

function QuizRunning({
  slide,
  sessionId,
  endsAt,
  savedAnswer,
  onChanged,
}: {
  slide: ParticipantSlide;
  sessionId: string;
  endsAt: string;
  savedAnswer?: { option_ids?: string[]; text?: string };
  onChanged(): void;
}) {
  const left = useCountdown(endsAt);
  const total = limitOf(slide);
  const isSelect = slide.type === "quiz_select";
  const multiple = isSelect && slide.settings.multiple_correct === true;
  const [picked, setPicked] = useState<string[]>(savedAnswer?.option_ids ?? []);
  const [text, setText] = useState(savedAnswer?.text ?? "");
  const [sentLocal, setSentLocal] = useState(false);
  const [sendState, setSendState] = useState<Send>({ kind: "idle" });
  const subId = useRef<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const locked = !!savedAnswer || sentLocal;
  const timeUp = left <= 0;
  const busy = sendState.kind === "sending" || sendState.kind === "retrying";

  async function send(answer: Record<string, unknown>) {
    subId.current ??= newSubmissionId();
    setSendState({ kind: "sending" });
    for (let attempt = 0; ; attempt++) {
      try {
        await participantApi.submit(sessionId, {
          slide_id: slide.id,
          answer: answer as never,
          client_submission_id: subId.current,
        });
        if (!alive.current) return;
        setSentLocal(true);
        setSendState({ kind: "idle" });
        onChanged();
        return;
      } catch (e) {
        // a dropped connection is retried with the same submission id, but only while the server would still accept it
        const stillOpen = serverNow() < Date.parse(endsAt) + GRACE_MS - 200;
        if (isApiError(e) && e.isNetwork && stillOpen && alive.current) {
          setSendState({ kind: "retrying" });
          await new Promise((r) => setTimeout(r, Math.min(1500, 400 * (attempt + 1))));
          continue;
        }
        if (!alive.current) return;
        if (isApiError(e) && e.code === "ANSWER_LOCKED") {
          setSentLocal(true);
          setSendState({ kind: "idle" });
          onChanged();
          return;
        }
        subId.current = null;
        setSendState({
          kind: "error",
          message: isApiError(e) ? (e.code === "QUIZ_TIME_UP" ? t("quiz.tooLate") : e.userMessage) : t("error.generic"),
        });
        return;
      }
    }
  }

  function tap(id: string) {
    if (locked || busy || timeUp) return;
    if (multiple) setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    else {
      setPicked([id]);
      void send({ option_ids: [id] });
    }
  }

  return (
    <article className="space-y-4">
      <div className="flex items-center gap-3">
        <span
          role="timer"
          aria-label={`${Math.ceil(left)} seconds left`}
          className={cn(
            "grid size-14 shrink-0 place-items-center rounded-full border-4 font-heading text-2xl font-bold tabular-nums",
            left <= 5 ? "border-danger-600 text-danger-700" : "border-green-600 text-navy-900",
          )}
        >
          {Math.ceil(left)}
        </span>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-ink-200" aria-hidden>
          <div
            className={cn("h-full rounded-full", left <= 5 ? "bg-danger-600" : "bg-green-500")}
            style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%` }}
          />
        </div>
      </div>
      <h1 className="font-heading text-xl leading-snug font-bold text-navy-900">{slide.title}</h1>

      {locked && (
        <p
          role="status"
          className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800 ring-1 ring-green-200"
        >
          ✓ {t("quiz.waitingForOthers")}
        </p>
      )}

      {isSelect ? (
        <>
          {multiple && !locked && <p className="text-sm text-ink-600">{t("quiz.chooseAll")}</p>}
          <div className="grid gap-3">
            {slide.options.map((o) => {
              const color = (o.meta?.color as QuizColor) ?? "blue";
              const shape = (o.meta?.shape as QuizShapeName) ?? "circle";
              const selected = picked.includes(o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  disabled={locked || busy || timeUp}
                  aria-pressed={selected}
                  onClick={() => tap(o.id)}
                  className={cn(
                    "flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-semibold transition-opacity focus-visible:ring-4 focus-visible:ring-navy-900 focus-visible:outline-none",
                    QUIZ_COLOR_CLASSES[color],
                    selected && "ring-4 ring-navy-900 ring-offset-2",
                    (locked || timeUp) && !selected && "opacity-35",
                  )}
                >
                  <QuizShape shape={shape} className="size-7" />
                  <span className="min-w-0 flex-1 leading-tight">{o.label}</span>
                  {selected && <span aria-hidden>✓</span>}
                </button>
              );
            })}
          </div>
          {multiple && !locked && (
            <Button
              size="lg"
              block
              disabled={!picked.length || busy || timeUp}
              onClick={() => void send({ option_ids: picked })}
            >
              {t("quiz.lockIn")}
            </Button>
          )}
        </>
      ) : (
        !locked && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim() && !busy && !timeUp) void send({ text: text.trim() });
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={Number(slide.settings.max_length ?? 60)}
              placeholder={t("quiz.typeHint")}
              aria-label={t("quiz.typeHint")}
              autoComplete="off"
              autoCapitalize="none"
              className="h-14 w-full rounded-xl bg-white px-4 text-lg ring-1 ring-ink-300 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
            <Button
              size="lg"
              block
              type="submit"
              disabled={!text.trim() || busy || timeUp}
              loading={sendState.kind === "sending"}
            >
              {t("answer.submit")}
            </Button>
          </form>
        )
      )}

      {sendState.kind === "retrying" && (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          {t("quiz.retrying")}
        </p>
      )}
      {sendState.kind === "error" && (
        <p role="alert" className="text-danger-700">
          {sendState.message}
        </p>
      )}
      {timeUp && !locked && <p className="font-semibold text-ink-700">{t("quiz.timeUp")}</p>}
    </article>
  );
}

/** After the timer: correct or not, the points earned, the total and the rank. */
function QuizResult({ outcome, slide }: { outcome: QuizOutcome; slide: ParticipantSlide }) {
  const tone = !outcome.answered ? "amber" : outcome.is_correct ? "green" : "red";
  const rightLabels =
    slide.type === "quiz_select"
      ? slide.options.filter((o) => outcome.correct_option_ids.includes(o.id)).map((o) => o.label)
      : outcome.accepted_answers;
  return (
    <article className="space-y-4 text-center">
      <div
        className={cn(
          "rounded-3xl px-5 py-8",
          tone === "green" && "bg-green-50 ring-1 ring-green-200",
          tone === "red" && "ring-danger-200 bg-danger-50 ring-1",
          tone === "amber" && "bg-amber-50 ring-1 ring-amber-200",
        )}
        role="status"
      >
        <p className="text-6xl" aria-hidden>
          {tone === "green" ? "✓" : tone === "red" ? "✗" : "⏱"}
        </p>
        <h1 className="mt-2 font-heading text-3xl font-extrabold text-navy-900">
          {!outcome.answered ? t("quiz.timeUp") : outcome.is_correct ? t("quiz.correct") : t("quiz.wrong")}
        </h1>
        {!outcome.answered && <p className="mt-1 text-ink-700">{t("quiz.noAnswer")}</p>}
        {outcome.points_awarded > 0 && (
          <p className="mt-3 font-heading text-4xl font-extrabold text-green-800 tabular-nums">
            {t("quiz.points", { points: outcome.points_awarded })}
          </p>
        )}
      </div>

      {!outcome.is_correct && rightLabels.length > 0 && (
        <div className="rounded-2xl bg-white p-4 text-left shadow-(--shadow-card)">
          <p className="text-sm font-semibold text-ink-500 uppercase">
            {rightLabels.length > 1 ? t("quiz.rightAnswers") : t("quiz.rightAnswer")}
          </p>
          <p className="mt-1 text-lg font-semibold text-navy-900">{rightLabels.join(", ")}</p>
        </div>
      )}

      <div className="rounded-2xl bg-white p-4 shadow-(--shadow-card)">
        <p className="font-heading text-2xl font-bold text-navy-900 tabular-nums">
          {t("quiz.total", { points: outcome.total_points })}
        </p>
        {outcome.rank !== null && (
          <p className="mt-1 text-ink-700">{t("quiz.rank", { rank: outcome.rank, total: outcome.total_players })}</p>
        )}
      </div>
      <p className="text-ink-600">{t("live.waitingNext")}</p>
    </article>
  );
}
