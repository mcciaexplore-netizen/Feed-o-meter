"use client";

import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { LiveState } from "@/lib/schemas";
import { isInteractiveType } from "@/lib/schemas";
import { useRealtime } from "@/lib/realtime/useRealtime";
import { Logo } from "@/components/brand/Logo";
import { SlideView } from "@/components/slides/SlideView";
import { useToast } from "@/components/ui/Toast";
import { formatCode, useJoinUrl } from "./useJoinUrl";
import { quizClockOf, toggleFullscreen, usePresenterKeys, useSessionControl } from "./useSessionControl";

/**
 * The projector window. Shows only combined results: no participant names (except leaderboard display names).
 * Keyboard: arrows/space = next/previous, H results, L lock, Q QR code, F full screen.
 */
export function ProjectorScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { state: live, online, refresh } = useRealtime({ kind: "presenter", sessionId });
  const ctl = useSessionControl(sessionId, live, refresh);
  const toast = useToast();
  const [qr, setQr] = useState(false);
  const [hint, setHint] = useState(true);
  const join = useJoinUrl(live?.session.join_code);

  useEffect(() => {
    const t = setTimeout(() => setHint(false), 5000);
    const show = () => {
      setHint(true);
      clearTimeout(t);
    };
    window.addEventListener("mousemove", show, { once: true });
    return () => clearTimeout(t);
  }, [hint]);
  useEffect(() => {
    if (ctl.error) toast(ctl.error, "error");
  }, [ctl.error, toast]);

  usePresenterKeys({
    next: ctl.next,
    prev: ctl.prev,
    results: ctl.toggleResults,
    lock: ctl.toggleLock,
    qr: () => setQr((v) => !v),
    fullscreen: toggleFullscreen,
    timer: ctl.startQuiz,
  });

  return (
    <main
      className="flex h-dvh w-screen items-center justify-center overflow-hidden bg-black"
      onDoubleClick={toggleFullscreen}
    >
      {!live ? (
        <p className="text-navy-200">Connecting…</p>
      ) : (
        <Stage live={live} theme={ctl.theme} joinDisplay={join.display} joinQr={join.qr} />
      )}
      <AnimatePresence>
        {qr && live && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-[3vh] bg-navy-950 text-white"
            onClick={() => setQr(false)}
          >
            <div className="rounded-3xl bg-white p-[3vh]">
              <QRCodeSVG value={join.qr} className="size-[55vh]" />
            </div>
            <p className="text-[3vh]">
              Go to <strong className="text-green-300">{join.display}</strong> and enter
            </p>
            <p className="font-heading text-[12vh] leading-none font-extrabold tracking-wider">
              {formatCode(live.session.join_code)}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      {!online && (
        <p className="fixed top-4 left-4 rounded-full bg-danger-600 px-3 py-1 text-sm text-white">
          Not connected, retrying…
        </p>
      )}
      <p
        className={`fixed bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-1.5 text-xs text-white/80 transition-opacity ${hint ? "opacity-100" : "opacity-0"}`}
      >
        → / ← next and back · T start quiz timer · H results · L lock voting · Q QR code · F full screen
      </p>
    </main>
  );
}

function Stage({
  live,
  theme,
  joinDisplay,
  joinQr,
}: {
  live: LiveState;
  theme: "light" | "navy";
  joinDisplay: string;
  joinQr: string;
}) {
  const s = live.session;
  const slide = live.current_slide;
  const strip = s.show_join_strip && slide?.type !== "join_instructions";

  if (s.status !== "live" || !slide) {
    return (
      <div className="flex flex-col items-center gap-6 text-center text-white">
        <Logo tone="light" />
        <p className="font-heading text-4xl font-bold">
          {s.status === "closed" ? "This session has ended. Thank you!" : s.title}
        </p>
        <p className="text-xl text-navy-200">{s.status === "closed" ? "" : "Waiting to start. Join now:"}</p>
        {s.status !== "closed" && (
          <>
            <div className="rounded-2xl bg-white p-4">
              <QRCodeSVG value={joinQr} className="size-48" />
            </div>
            <p className="text-2xl">
              <strong className="text-green-300">{joinDisplay}</strong> · code{" "}
              <strong className="font-heading text-4xl tracking-wider">{formatCode(s.join_code)}</strong>
            </p>
          </>
        )}
      </div>
    );
  }
  const interactive = isInteractiveType(slide.type);
  return (
    <div className="@container relative" style={{ width: `min(100vw, calc(100dvh * 16 / ${strip ? 9.8 : 9}))` }}>
      {strip && (
        <div
          data-theme={theme}
          className="flex h-[5cqw] items-center justify-between bg-(--slide-surface) px-[2.5cqw] text-[1.6cqw] text-(--slide-fg)"
        >
          <span>
            Join at <strong className="text-(--slide-accent)">{joinDisplay}</strong> · code{" "}
            <strong className="font-heading tracking-wider">{formatCode(s.join_code)}</strong>
          </span>
          <span className="tabular-nums">{live.joined_count} joined</span>
        </div>
      )}
      <div className="relative">
        <SlideView
          slide={slide}
          theme={theme}
          results={interactive || slide.type === "leaderboard" ? live.results : undefined}
          resultsHidden={!!live.slide_state && !live.slide_state.results_visible}
          quiz={quizClockOf(live)}
          joinCode={formatCode(s.join_code)}
          joinUrl={joinDisplay}
          label={slide.title}
        />
        {interactive && (
          <div className="absolute right-[2cqw] bottom-[1.6cqw] flex items-center gap-[1cqw] text-[1.5cqw]">
            {live.slide_state?.voting_locked && (
              <span className="rounded-full bg-black/60 px-[1.2cqw] py-[0.4cqw] text-white">Voting closed</span>
            )}
            <span className="rounded-full bg-black/60 px-[1.2cqw] py-[0.4cqw] text-white tabular-nums">
              {live.response_count} of {live.expected_count} responded
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
