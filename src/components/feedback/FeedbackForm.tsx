"use client";

/**
 * The emailed feedback form: one question per screen, Back and Next, a progress bar, and one Submit at the end that
 * sends ALL answers in a single request to the Development Team API (never one request per question).
 * While the person fills it in, their answers are kept on this phone, so a closed browser or a dead battery does not
 * lose them. The "thank you" only shows after the API has confirmed the save.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { saveFeedbackResponses, type LinkParams, type SaveOutcome } from "@/lib/api/devteam";
import { buildResponses } from "@/lib/devteam/responses";
import { t } from "@/lib/i18n";
import type { EventFeedbackForm } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import {
  AUTO_NEXT_MS,
  AnswerInput,
  answeredWithOneTap,
  finishAnswer,
  hideNextButton,
  initialAnswer,
  type AnswerValue,
} from "@/components/participant/session/answers";
import { Question } from "@/components/participant/session/Question";
import { clearDraft, loadDraft, saveDraft } from "./draft";

export type FormDone = { kind: "saved" } | { kind: "completed" } | { kind: "invalid" } | { kind: "expired" };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_AUTO_RETRIES = 5;

type Sending = { kind: "idle" } | { kind: "sending" } | { kind: "retrying" } | { kind: "message"; text: string };

export function FeedbackForm({
  form,
  link,
  onDone,
}: {
  form: EventFeedbackForm;
  link: LinkParams;
  onDone(done: FormDone): void;
}) {
  const { screens } = form;
  const draftKey = { eventId: link.eventId, participantId: link.participantId };
  // the answers typed so far (restored from this phone if the page was closed)
  const [saved] = useState(() => loadDraft(draftKey, form.published_at));
  const [index, setIndex] = useState(() => Math.min(saved?.index ?? 0, screens.length - 1));
  const [drafts, setDrafts] = useState<Record<string, AnswerValue>>(saved?.drafts ?? {});
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState<Sending>({ kind: "idle" });
  const [advancing, setAdvancing] = useState(false); // a one-tap answer was just given and the form is about to move on
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const screen = screens[index]!;
  const slide = screen.slide;
  const isLast = index === screens.length - 1;
  const busy = sending.kind === "sending" || sending.kind === "retrying";
  const value = drafts[screen.screen_id] ?? initialAnswer(slide);
  const tapOnly = hideNextButton(slide, value, { required: screen.required, isLast, advancing });

  // keep the draft on this phone
  useEffect(() => {
    saveDraft(draftKey, { published_at: form.published_at, index, drafts });
    // draftKey is built from the link ids, which never change on this page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, drafts, form.published_at]);

  /** The checked answer of every screen answered so far, in the shape the API step needs. */
  const checked = useMemo(() => {
    const out: Record<string, AnswerValue> = {};
    for (const s of screens) {
      const d = drafts[s.screen_id];
      if (d === undefined || same(d, initialAnswer(s.slide))) continue;
      const r = finishAnswer(s.slide, d);
      if ("answer" in r) out[s.screen_id] = r.answer;
    }
    return out;
  }, [screens, drafts]);

  /** Is this screen fine to leave? Sets the message if not. */
  function screenOk(): boolean {
    const d = drafts[screen.screen_id];
    const untouched = d === undefined || same(d, initialAnswer(slide));
    if (untouched && !screen.required) return true; // an optional question left empty
    if (untouched && screen.required && slide.type !== "ranking") {
      setProblem(t("answer.required"));
      return false;
    }
    const r = finishAnswer(slide, d ?? initialAnswer(slide));
    if ("problem" in r) {
      setProblem(r.problem || t("answer.required"));
      return false;
    }
    return true;
  }

  // the pending "move to the next question" after a one-tap answer
  const autoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(autoTimer.current), []);

  function go(to: number) {
    clearTimeout(autoTimer.current);
    setAdvancing(false);
    setProblem(null);
    setIndex(to);
    window.scrollTo({ top: 0 });
  }

  async function submit() {
    if (busy || !screenOk()) return;
    // a required ranking that was never touched still counts: its starting order is a valid answer
    const answers = { ...checked };
    const d = drafts[screen.screen_id];
    if (d === undefined && screen.required && slide.type === "ranking") {
      const r = finishAnswer(slide, initialAnswer(slide));
      if ("answer" in r) answers[screen.screen_id] = r.answer;
    }
    // every required question, on any screen, must have an answer
    const missing = screens.findIndex((s) => s.required && !answers[s.screen_id]);
    if (missing >= 0) {
      go(missing);
      setProblem(t("answer.required"));
      return;
    }
    const responses = buildResponses(form, answers);
    if (responses.length === 0) {
      setProblem(t("feedback.answerOne"));
      return;
    }
    setProblem(null);
    setSending({ kind: "sending" });
    for (let attempt = 0; ; attempt++) {
      const out: SaveOutcome = await saveFeedbackResponses(link, responses);
      if (!alive.current) return;
      if (out.kind === "network" && attempt < MAX_AUTO_RETRIES) {
        // keep the answers, say so, and try again with a growing pause (nothing was saved, so this is safe)
        setSending({ kind: "retrying" });
        await sleep(Math.min(15_000, 2000 * 2 ** attempt));
        continue;
      }
      switch (out.kind) {
        case "saved":
        case "completed":
          clearDraft(draftKey);
          onDone({ kind: out.kind });
          return;
        case "invalid":
        case "expired":
          onDone({ kind: out.kind });
          return;
        case "network":
          setSending({ kind: "message", text: t("feedback.stillNotSent") });
          return;
        case "bad_request":
          setSending({ kind: "message", text: t("feedback.badSubmit") });
          return;
        default:
          setSending({ kind: "message", text: t("feedback.submitFailed") });
          return;
      }
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium text-ink-500">{form.event_title}</p>
        <div className="mb-1 flex items-center justify-between text-sm text-ink-600">
          <span className="tabular-nums">{t("nav.progress", { current: index + 1, total: screens.length })}</span>
          {screen.required && <span aria-label="Required">*</span>}
        </div>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={screens.length}
          aria-valuenow={index + 1}
          aria-label={t("nav.progress", { current: index + 1, total: screens.length })}
          className="h-2 overflow-hidden rounded-full bg-ink-200"
        >
          <div
            className="h-full rounded-full bg-green-500 transition-[width] duration-300"
            style={{ width: `${((index + 1) / screens.length) * 100}%` }}
          />
        </div>
      </div>

      <Question slide={slide} key={screen.screen_id}>
        <AnswerInput
          slide={slide}
          value={value}
          onChange={(v) => {
            setDrafts((m) => ({ ...m, [screen.screen_id]: v }));
            setProblem(null);
            if (sending.kind === "message") setSending({ kind: "idle" });
            clearTimeout(autoTimer.current);
            // a one-tap answer is already complete and valid, so the form moves on by itself
            const tapped = !isLast && answeredWithOneTap(slide, v);
            setAdvancing(tapped);
            if (tapped) autoTimer.current = setTimeout(() => go(index + 1), AUTO_NEXT_MS);
          }}
        />
      </Question>

      <div className="sticky bottom-0 -mx-4 bg-ink-50/95 px-4 pt-2 pb-4 backdrop-blur">
        {problem && (
          <p role="alert" className="mb-2 rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700">
            {problem}
          </p>
        )}
        {sending.kind === "retrying" && (
          <p
            role="status"
            className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200"
          >
            {t("feedback.notSent")}
          </p>
        )}
        {sending.kind === "message" && (
          <p role="alert" className="mb-2 rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700">
            {sending.text}
          </p>
        )}
        {/* a required tap-to-answer question has no Next: tapping the answer is the way forward */}
        {!(tapOnly && index === 0) && (
          <div className="flex gap-3">
            <Button variant="secondary" size="lg" disabled={index === 0 || busy} onClick={() => go(index - 1)}>
              {t("nav.back")}
            </Button>
            {!tapOnly && (
              <Button
                size="lg"
                className="flex-1"
                loading={busy}
                onClick={() => {
                  if (isLast) void submit();
                  else if (screenOk()) go(index + 1);
                }}
              >
                {isLast ? t("nav.submitFeedback") : t("nav.next")}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
