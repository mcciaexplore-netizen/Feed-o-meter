"use client";

/**
 * Self-paced feedback on the phone ("audience" pace): one question per screen, Back and Next, a progress bar,
 * required-answer checks and a final "Submit feedback". Each answer is sent when the person moves on, so closing the
 * browser and coming back resumes on the slide they stopped at, with their earlier answers kept. If the network
 * drops, answers wait in the outbox and are sent again automatically.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { participantApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { t } from "@/lib/i18n";
import type { ParticipantSlide, ParticipantState } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { PhoneMessage } from "../PhoneShell";
import {
  AUTO_NEXT_MS,
  AnswerInput,
  RESPONSE_TYPES,
  answeredWithOneTap,
  finishAnswer,
  hideNextButton,
  initialAnswer,
  type AnswerValue,
} from "./answers";
import { CONTENT_TYPES, ContentSlide } from "./ContentSlide";
import { Question } from "./Question";
import { useOutbox } from "./useOutbox";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function SelfPaced({
  state,
  sessionId,
  onChanged,
  home,
}: {
  state: ParticipantState;
  sessionId: string;
  onChanged(): void;
  home: string;
}) {
  // Q&A, quiz and leaderboard slides are for live sessions; everything else shows here
  const slides = useMemo(
    () => (state.slides ?? []).filter((s) => RESPONSE_TYPES.has(s.type) || CONTENT_TYPES.has(s.type)),
    [state.slides],
  );
  const saved = useMemo(
    () => Object.fromEntries(state.my_responses.map((r) => [r.slide_id, r.answer as AnswerValue])),
    [state.my_responses],
  );
  const outbox = useOutbox(sessionId, onChanged);

  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      slides.findIndex((s) => s.id === state.last_slide_id),
    ),
  );
  const [done, setDone] = useState(!!state.completed_at);
  const [drafts, setDrafts] = useState<Record<string, AnswerValue>>({});
  const [sent, setSent] = useState<Record<string, AnswerValue>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  // the pending "move to the next question" after a one-tap answer
  const autoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [advancing, setAdvancing] = useState(false);
  useEffect(() => () => clearTimeout(autoTimer.current), []);

  // each new slide starts at the top of the page
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [index, done]);

  if (!slides.length) return <PhoneMessage title={t("self.nothing")} />;
  // once submitted this is final: reopening the link shows the same thank-you, with no way back into the questions
  if (done) return <PhoneMessage title={t("thanks.title")} body={t("thanks.body")} tone="success" />;

  const slide = slides[Math.min(index, slides.length - 1)]!;
  const isLast = index >= slides.length - 1;
  const isResponse = RESPONSE_TYPES.has(slide.type);
  const baseline = sent[slide.id] ?? saved[slide.id];
  const canChange = (slide.settings as { allow_change_answer?: boolean }).allow_change_answer !== false;
  const lockedIn = isResponse && !!baseline && !canChange;
  const value = drafts[slide.id] ?? baseline ?? initialAnswer(slide);
  const hasAnswer = (s: ParticipantSlide) => !!(sent[s.id] ?? saved[s.id]);
  // a required tap-to-answer question has no Next: tapping the answer is the way forward
  const tapOnly =
    isResponse &&
    hideNextButton(slide, value, {
      required: (slide.settings as { required?: boolean }).required === true,
      isLast,
      advancing,
    });

  /**
   * Check the answer on this slide and queue it for sending. Returns false when the person must fix something first.
   * `justGiven` is an answer tapped a moment ago that the screen has not re-drawn with yet (used by the auto-advance).
   */
  function commitCurrent(justGiven?: AnswerValue): boolean {
    if (!isResponse || lockedIn) return true;
    const draft = justGiven ?? drafts[slide.id];
    const touched = draft !== undefined && !same(draft, baseline ?? initialAnswer(slide));
    const required = (slide.settings as { required?: boolean }).required === true;
    if (!touched && baseline) return true; // nothing changed since it was saved
    if (!touched && !required) return true; // an optional question left empty
    if (!touched && required && slide.type !== "ranking") {
      setProblem(t("answer.required"));
      return false;
    }
    const result = finishAnswer(slide, justGiven ?? value);
    if ("problem" in result) {
      setProblem(result.problem || t("answer.required"));
      return false;
    }
    if (baseline && same(result.answer, baseline)) return true;
    setSent((m) => ({ ...m, [slide.id]: result.answer }));
    outbox.send(slide.id, result.answer);
    return true;
  }

  function move(to: number) {
    clearTimeout(autoTimer.current);
    setAdvancing(false);
    setProblem(null);
    setIndex(to);
    const target = slides[to];
    if (target) participantApi.saveProgress(sessionId, target.id).catch(() => undefined); // best effort: only for resume
  }

  async function submitAll() {
    if (!commitCurrent()) return;
    setFinishing(true);
    setProblem(null);
    try {
      if (!(await outbox.settle())) {
        setProblem(t("self.waitingConnection"));
        return;
      }
      await participantApi.complete(sessionId);
      setDone(true);
      onChanged();
    } catch (e) {
      if (isApiError(e, "INVALID_ANSWER")) {
        setProblem(e.userMessage);
        const missing = slides.findIndex(
          (s) =>
            RESPONSE_TYPES.has(s.type) && (s.settings as { required?: boolean }).required === true && !hasAnswer(s),
        );
        if (missing >= 0 && missing !== index) move(missing);
      } else setProblem(isApiError(e) ? e.userMessage : t("error.generic"));
    } finally {
      setFinishing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1 flex items-center justify-between text-sm text-ink-600">
          <span className="tabular-nums">{t("nav.progress", { current: index + 1, total: slides.length })}</span>
          {isResponse && (slide.settings as { required?: boolean }).required === true && <span>*</span>}
        </div>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={slides.length}
          aria-valuenow={index + 1}
          aria-label={t("nav.progress", { current: index + 1, total: slides.length })}
          className="h-2 overflow-hidden rounded-full bg-ink-200"
        >
          <div
            className="h-full rounded-full bg-green-500 transition-[width] duration-300"
            style={{ width: `${((index + 1) / slides.length) * 100}%` }}
          />
        </div>
      </div>

      {outbox.pending.length > 0 && (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
          {t("answer.notSent")}
        </p>
      )}
      {outbox.failure && (
        <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
          {outbox.failure}
        </p>
      )}

      {isResponse ? (
        <Question slide={slide} key={slide.id}>
          {lockedIn ? (
            <p
              role="status"
              className="rounded-xl bg-green-50 px-4 py-3 font-semibold text-green-800 ring-1 ring-green-200"
            >
              ✓ {t("answer.thanks")}
            </p>
          ) : (
            <AnswerInput
              slide={slide}
              value={value}
              onChange={(v) => {
                setDrafts((m) => ({ ...m, [slide.id]: v }));
                setProblem(null);
                clearTimeout(autoTimer.current);
                const tapped = !isLast && answeredWithOneTap(slide, v);
                setAdvancing(tapped);
                if (tapped)
                  autoTimer.current = setTimeout(() => {
                    if (commitCurrent(v)) move(index + 1);
                  }, AUTO_NEXT_MS);
              }}
            />
          )}
        </Question>
      ) : (
        <ContentSlide slide={slide} key={slide.id} />
      )}

      <div className="sticky bottom-0 -mx-4 bg-ink-50/95 px-4 pt-2 pb-4 backdrop-blur">
        {/* inside the pinned bar so the message is always on screen, however long the question is */}
        {problem && (
          <p role="alert" className="mb-2 rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700">
            {problem}
          </p>
        )}
        {!(tapOnly && index === 0) && (
          <div className="flex gap-3">
            <Button variant="secondary" size="lg" disabled={index === 0 || finishing} onClick={() => move(index - 1)}>
              {t("nav.back")}
            </Button>
            {!tapOnly && (
              <Button
                size="lg"
                className="flex-1"
                loading={finishing}
                onClick={() => {
                  if (isLast) void submitAll();
                  else if (commitCurrent()) move(index + 1);
                }}
              >
                {isLast ? t("nav.submitFeedback") : t("nav.next")}
              </Button>
            )}
          </div>
        )}
        <Link href={home} className="mt-2 block text-center text-sm text-ink-600 underline">
          {t("live.backHome")}
        </Link>
      </div>
    </div>
  );
}
