"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { sessionsApi } from "@/lib/api";
import type { LiveState, SlideResults } from "@/lib/schemas";
import { getSettings, isInteractiveType } from "@/lib/schemas";
import { SLIDE_TYPE_LABELS } from "@/lib/slides/defaults";
import { announceChange } from "@/lib/realtime/localSync";
import { useCountdown } from "@/lib/realtime/useCountdown";
import { useRealtime } from "@/lib/realtime/useRealtime";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Badge, ErrorNotice } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { SlideView } from "@/components/slides/SlideView";
import { errorMessage } from "@/components/admin/common";
import { formatCode, useJoinUrl } from "./useJoinUrl";
import { quizClockOf, toggleFullscreen, usePresenterKeys, useSessionControl } from "./useSessionControl";

export function PresenterView() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { state: live, error, online, refresh } = useRealtime({ kind: "presenter", sessionId });
  const ctl = useSessionControl(sessionId, live, refresh);
  const toast = useToast();
  const join = useJoinUrl(live?.session.join_code);
  const [confirm, setConfirm] = useState<"start" | "end" | "reset" | "reopen" | null>(null);

  useEffect(() => {
    if (ctl.error) toast(ctl.error, "error");
  }, [ctl.error, toast]);

  usePresenterKeys({
    next: ctl.next,
    prev: ctl.prev,
    results: ctl.toggleResults,
    lock: ctl.toggleLock,
    fullscreen: toggleFullscreen,
    timer: ctl.startQuiz,
  });

  const lifecycle = useMutation({
    mutationFn: (what: "start" | "end" | "reopen") =>
      what === "start"
        ? sessionsApi.start(sessionId)
        : what === "end"
          ? sessionsApi.end(sessionId)
          : sessionsApi.reopen(sessionId),
    onSuccess: (_s, what) => {
      refresh();
      announceChange(sessionId);
      toast(what === "start" ? "Session is live" : what === "end" ? "Session closed" : "Session reopened");
      setConfirm(null);
    },
    onError: (e) => {
      toast(errorMessage(e), "error");
      setConfirm(null);
    },
  });
  const strip = useMutation({
    mutationFn: (show: boolean) => sessionsApi.update(sessionId, { show_join_strip: show }),
    onSuccess: () => {
      refresh();
      announceChange(sessionId);
    },
  });

  function openProjector() {
    const w = window.open(`/present/${sessionId}`, `pulse-projector-${sessionId}`, "popup,width=1280,height=720");
    if (!w)
      toast(
        "Your browser blocked the window. Allow pop-ups for this site, or open the projector link in a new tab.",
        "error",
      );
  }

  if (error && !live)
    return (
      <div className="p-8">
        <ErrorNotice title="Could not open this session" message={error.userMessage} />
      </div>
    );
  if (!live) return <div className="flex min-h-screen items-center justify-center text-ink-500">Connecting…</div>;

  const s = live.session;
  const slide = live.current_slide;
  const st = live.slide_state;
  const interactive = !!slide && isInteractiveType(slide.type);

  return (
    <div className="flex min-h-screen flex-col bg-ink-50">
      <header className="flex flex-wrap items-center gap-3 border-b border-ink-200 bg-white px-4 py-3">
        <Logo showProduct={false} />
        <div className="min-w-0">
          <h1 className="truncate font-heading text-lg font-semibold text-navy-900">{s.title}</h1>
          <p className="text-xs text-ink-500">Presenter view · only you see this screen</p>
        </div>
        <Badge tone={s.status === "live" ? "green" : s.status === "closed" ? "navy" : "neutral"}>
          {s.status === "live" ? "● Live" : s.status === "closed" ? "Closed" : "Not started"}
        </Badge>
        <span className="rounded-lg bg-navy-50 px-3 py-1 text-sm text-navy-800">
          Code <strong className="font-heading tracking-wider">{formatCode(s.join_code)}</strong>
        </span>
        <span className="text-sm text-ink-600 tabular-nums">
          {live.joined_count} joined · {live.online_count} online · {live.expected_count} registered
        </span>
        {!online && <Badge tone="danger">Reconnecting…</Badge>}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="secondary" onClick={openProjector}>
            Open projector window
          </Button>
          {s.status === "draft" && <Button onClick={() => setConfirm("start")}>Start session</Button>}
          {s.status === "live" && (
            <Button variant="danger" onClick={() => setConfirm("end")}>
              End session
            </Button>
          )}
          {s.status === "closed" && (
            <Button variant="secondary" onClick={() => setConfirm("reopen")}>
              Reopen
            </Button>
          )}
          <Link
            href={`/admin/programs/${s.program_id}?tab=sessions`}
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-navy-800 hover:bg-navy-50"
          >
            Exit
          </Link>
        </div>
      </header>

      {s.status === "draft" ? (
        <div className="m-auto max-w-lg p-8 text-center">
          <h2 className="text-2xl font-bold text-navy-900">Ready when you are</h2>
          <p className="mt-2 text-ink-600">
            Open the projector window on the big screen, then start the session. Participants can already open their
            links and will wait on a &quot;starting soon&quot; screen.
          </p>
          <p className="mt-4 text-sm text-ink-500">
            Join link for anyone without a WhatsApp link: <strong>{join.display}</strong> · code{" "}
            {formatCode(s.join_code)}
          </p>
          <Button size="lg" className="mt-6" onClick={() => setConfirm("start")}>
            Start session
          </Button>
        </div>
      ) : (
        <div className="grid flex-1 gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <section className="min-w-0 space-y-3">
            {slide ? (
              <>
                <div className="relative">
                  <SlideView
                    slide={slide}
                    theme={ctl.theme}
                    results={interactive || slide.type === "leaderboard" ? live.results : undefined}
                    quiz={quizClockOf(live)}
                    joinCode={formatCode(s.join_code)}
                    joinUrl={join.display}
                    className="rounded-lg shadow-(--shadow-card)"
                    label={`Current slide: ${slide.title}`}
                  />
                  {interactive && st && !st.results_visible && (
                    <span className="absolute top-3 right-3 rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-navy-900">
                      Results hidden on the projector
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={ctl.prev}
                    disabled={ctl.index <= 0 || ctl.busy}
                    aria-keyshortcuts="ArrowLeft"
                  >
                    ← Back
                  </Button>
                  <Button
                    onClick={ctl.next}
                    disabled={ctl.index < 0 || ctl.index >= ctl.slides.length - 1 || ctl.busy}
                    aria-keyshortcuts="ArrowRight"
                  >
                    Next →
                  </Button>
                  <span className="px-2 text-sm text-ink-600">
                    Slide {ctl.index + 1} of {ctl.slides.length} · {SLIDE_TYPE_LABELS[slide.type]}
                  </span>
                  {interactive && st && (
                    <>
                      {st.quiz_status && <QuizTimerControls live={live} ctl={ctl} />}
                      <Button variant="secondary" onClick={ctl.toggleResults} aria-keyshortcuts="H">
                        {st.results_visible ? "Hide results (H)" : "Show results (H)"}
                      </Button>
                      <Button variant="secondary" onClick={ctl.toggleLock} aria-keyshortcuts="L">
                        {st.voting_locked ? "Open voting (L)" : "Lock voting (L)"}
                      </Button>
                      <Button variant="ghost" className="text-danger-700" onClick={() => setConfirm("reset")}>
                        {st.quiz_status ? "Reset question" : "Reset results"}
                      </Button>
                    </>
                  )}
                  <label className="ml-auto flex items-center gap-2 text-sm text-ink-700">
                    <input
                      type="checkbox"
                      className="accent-brand-500"
                      checked={s.show_join_strip}
                      onChange={(e) => strip.mutate(e.target.checked)}
                    />
                    Show join strip on the projector
                  </label>
                </div>
              </>
            ) : (
              <p className="text-ink-500">No slide selected.</p>
            )}
            <SlideStrip ctl={ctl} currentId={slide?.id ?? null} theme={ctl.theme} />
          </section>

          <aside className="space-y-4">
            {interactive && <ResponseCount live={live} />}
            {slide?.type === "open_ended" &&
              getSettings("open_ended", slide.settings).moderation &&
              live.results?.type === "open_ended" && (
                <ModerationPanel results={live.results} sessionId={sessionId} onDone={refresh} />
              )}
            {slide?.type === "qna" && live.results?.type === "qna" && (
              <QnaPanel results={live.results} sessionId={sessionId} onDone={refresh} />
            )}
            {interactive && slide && <NotResponded sessionId={sessionId} slideId={slide.id} version={live.version} />}
            <Card title="Next slide">
              {live.next_slide ? (
                <SlideView
                  slide={live.next_slide}
                  theme={ctl.theme}
                  className="rounded-md"
                  label={`Next: ${live.next_slide.title}`}
                />
              ) : (
                <p className="text-sm text-ink-500">This is the last slide.</p>
              )}
            </Card>
            <Card title="Speaker notes">
              <p className="text-sm whitespace-pre-line text-ink-800">
                {slide?.speaker_notes || <span className="text-ink-400">No notes for this slide.</span>}
              </p>
            </Card>
            <p className="text-xs text-ink-500">
              Keys: → / ← next and back · T start quiz timer · H show or hide results · L lock voting · F full screen
            </p>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={confirm === "start"}
        danger={false}
        onCancel={() => setConfirm(null)}
        onConfirm={() => lifecycle.mutate("start")}
        loading={lifecycle.isPending}
        title="Start the session?"
        body="Phones that are waiting will show the first slide."
        confirmLabel="Start session"
      />
      <ConfirmDialog
        open={confirm === "end"}
        onCancel={() => setConfirm(null)}
        onConfirm={() => lifecycle.mutate("end")}
        loading={lifecycle.isPending}
        title="End the session?"
        body="Phones will show “This session has ended. Thank you.” No more answers are accepted. You can reopen it later."
        confirmLabel="End session"
      />
      <ConfirmDialog
        open={confirm === "reopen"}
        danger={false}
        onCancel={() => setConfirm(null)}
        onConfirm={() => lifecycle.mutate("reopen")}
        loading={lifecycle.isPending}
        title="Reopen the session?"
        body="It goes live again. If its join code is now used by another session, it gets a new code."
        confirmLabel="Reopen"
      />
      <ConfirmDialog
        open={confirm === "reset"}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          ctl.reset();
          setConfirm(null);
        }}
        title="Reset this slide's results?"
        body="All answers to this slide in this session are deleted, so people can answer again. This is recorded in the audit log and cannot be undone."
        confirmLabel="Reset results"
      />
    </div>
  );
}

/** Start the countdown on a quiz question, watch it, or stop it early. */
function QuizTimerControls({ live, ctl }: { live: LiveState; ctl: ReturnType<typeof useSessionControl> }) {
  const st = live.slide_state!;
  const left = useCountdown(st.quiz_status === "running" ? st.quiz_ends_at : null);
  if (st.quiz_status === "not_started")
    return (
      <Button onClick={ctl.startQuiz} disabled={ctl.busy} aria-keyshortcuts="T">
        ▶ Start timer (T)
      </Button>
    );
  if (st.quiz_status === "running")
    return (
      <>
        <span className="rounded-full bg-green-50 px-3 py-1.5 text-sm font-semibold text-green-800 tabular-nums">
          ⏱ {Math.ceil(left)}s left
        </span>
        <Button variant="secondary" onClick={ctl.endQuiz} disabled={ctl.busy}>
          End timer now
        </Button>
      </>
    );
  return (
    <span className="rounded-full bg-navy-50 px-3 py-1.5 text-sm font-semibold text-navy-800">Time&apos;s up</span>
  );
}

function Card({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl bg-white p-4 shadow-(--shadow-card) ring-1 ring-ink-200/70", className)}>
      <h2 className="mb-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">{title}</h2>
      {children}
    </section>
  );
}

function ResponseCount({ live }: { live: LiveState }) {
  const pct = live.expected_count ? Math.round((live.response_count / live.expected_count) * 100) : 0;
  return (
    <Card title="Responses">
      <p className="font-heading text-3xl font-bold text-navy-900 tabular-nums">
        {live.response_count} <span className="text-lg font-medium text-ink-500">of {live.expected_count}</span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100">
        <div
          className="h-full rounded-full bg-green-500 transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      {live.slide_state?.voting_locked && <p className="mt-2 text-sm font-medium text-amber-800">Voting is locked</p>}
    </Card>
  );
}

function NotResponded({ sessionId, slideId, version }: { sessionId: string; slideId: string; version: number }) {
  const q = useQuery({
    queryKey: ["responders", sessionId, slideId, version],
    queryFn: () => sessionsApi.responders(sessionId, slideId),
    placeholderData: (prev) => prev,
    staleTime: 2000,
  });
  const [showAll, setShowAll] = useState(false);
  const list = q.data?.not_responded ?? [];
  const joined = list.filter((p) => p.joined);
  const shown = showAll ? list : joined;
  return (
    <Card title={`Not responded yet (${list.length})`}>
      <p className="mb-2 text-xs text-ink-500">Names are only on this laptop, never on the projector.</p>
      <div className="mb-2 flex gap-2 text-xs">
        <button
          type="button"
          className={cn("rounded-full px-2 py-0.5", !showAll ? "bg-navy-900 text-white" : "bg-ink-100")}
          onClick={() => setShowAll(false)}
        >
          Joined ({joined.length})
        </button>
        <button
          type="button"
          className={cn("rounded-full px-2 py-0.5", showAll ? "bg-navy-900 text-white" : "bg-ink-100")}
          onClick={() => setShowAll(true)}
        >
          Everyone ({list.length})
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-green-800">
          {list.length === 0 ? "Everyone has responded." : "Everyone who joined has responded."}
        </p>
      ) : (
        <ul className="max-h-56 space-y-1 overflow-y-auto text-sm">
          {shown.map((p) => (
            <li key={p.participant_id} className="flex items-center justify-between gap-2">
              <span className="truncate">{p.full_name}</span>
              {!p.joined && <span className="text-xs text-ink-400">not joined</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ModerationPanel({
  results,
  sessionId,
  onDone,
}: {
  results: Extract<SlideResults, { type: "open_ended" }>;
  sessionId: string;
  onDone(): void;
}) {
  const toast = useToast();
  const pending = results.entries.filter((e) => e.moderation_status === "pending");
  const mod = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "rejected" }) =>
      sessionsApi.moderateResponse(id, status),
    onSuccess: () => {
      onDone();
      announceChange(sessionId);
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  return (
    <Card title={`Waiting for approval (${pending.length})`}>
      {pending.length === 0 ? (
        <p className="text-sm text-ink-500">Nothing to approve.</p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {pending.map((e) => (
            <li key={e.response_id} className="rounded-lg bg-ink-50 p-2 text-sm">
              <p>{e.text}</p>
              <div className="mt-1 flex gap-2">
                <Button size="sm" onClick={() => mod.mutate({ id: e.response_id, status: "approved" })}>
                  Show
                </Button>
                <Button size="sm" variant="ghost" onClick={() => mod.mutate({ id: e.response_id, status: "rejected" })}>
                  Hide
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function QnaPanel({
  results,
  sessionId,
  onDone,
}: {
  results: Extract<SlideResults, { type: "qna" }>;
  sessionId: string;
  onDone(): void;
}) {
  const toast = useToast();
  const [sort, setSort] = useState<"votes" | "newest">("votes");
  const questions = useMemo(
    () =>
      [...results.questions].sort((a, b) =>
        sort === "votes"
          ? b.upvote_count - a.upvote_count || b.created_at.localeCompare(a.created_at)
          : b.created_at.localeCompare(a.created_at),
      ),
    [results.questions, sort],
  );
  const mod = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "visible" | "answered" | "hidden" }) =>
      sessionsApi.moderateQna(id, status),
    onSuccess: () => {
      onDone();
      announceChange(sessionId);
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const label = {
    pending: "Waiting for approval",
    visible: "On screen",
    answered: "Answered",
    hidden: "Hidden",
  } as const;
  return (
    <Card title={`Questions (${questions.length})`}>
      <div className="mb-2 flex gap-2 text-xs">
        {(["votes", "newest"] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={cn("rounded-full px-2 py-0.5", sort === k ? "bg-navy-900 text-white" : "bg-ink-100")}
            onClick={() => setSort(k)}
          >
            {k === "votes" ? "Most votes" : "Newest"}
          </button>
        ))}
      </div>
      {questions.length === 0 ? (
        <p className="text-sm text-ink-500">No questions yet.</p>
      ) : (
        <ul className="max-h-96 space-y-2 overflow-y-auto">
          {questions.map((q) => (
            <li
              key={q.id}
              className={cn(
                "rounded-lg p-2 text-sm",
                q.status === "pending" ? "bg-amber-50 ring-1 ring-amber-200" : "bg-ink-50",
                q.status === "hidden" && "opacity-60",
              )}
            >
              <p>
                <span className="mr-2 font-semibold text-green-800">▲ {q.upvote_count}</span>
                {q.text}
              </p>
              <p className="mt-1 text-xs text-ink-500">
                {label[q.status]} · {formatTime(q.created_at)}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {q.status !== "visible" && (
                  <Button
                    size="sm"
                    variant={q.status === "pending" ? "primary" : "ghost"}
                    onClick={() => mod.mutate({ id: q.id, status: "visible" })}
                  >
                    {q.status === "pending" ? "Approve" : "Show"}
                  </Button>
                )}
                {q.status !== "answered" && (
                  <Button size="sm" variant="ghost" onClick={() => mod.mutate({ id: q.id, status: "answered" })}>
                    Mark answered
                  </Button>
                )}
                {q.status !== "hidden" && (
                  <Button size="sm" variant="ghost" onClick={() => mod.mutate({ id: q.id, status: "hidden" })}>
                    Hide
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function SlideStrip({
  ctl,
  currentId,
  theme,
}: {
  ctl: ReturnType<typeof useSessionControl>;
  currentId: string | null;
  theme: "light" | "navy";
}) {
  return (
    <nav aria-label="All slides" className="overflow-x-auto pb-2">
      <ol className="flex gap-2">
        {ctl.slides.map((s, i) => (
          <li key={s.id} className="w-36 shrink-0">
            <button
              type="button"
              onClick={() => ctl.goto(s.id)}
              aria-current={s.id === currentId || undefined}
              aria-label={`Go to slide ${i + 1}: ${s.title || SLIDE_TYPE_LABELS[s.type]}`}
              className={cn(
                "block w-full overflow-hidden rounded-md ring-2",
                s.id === currentId ? "ring-brand-500" : "ring-transparent hover:ring-ink-300",
              )}
            >
              <div className="pointer-events-none">
                <SlideView slide={s} theme={theme} />
              </div>
            </button>
            <p className="mt-1 truncate text-xs text-ink-500">
              {i + 1}. {SLIDE_TYPE_LABELS[s.type]}
            </p>
          </li>
        ))}
      </ol>
    </nav>
  );
}
