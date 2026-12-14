"use client";

import { notFound, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { EventScreen } from "@/lib/schemas";
import { Logo } from "@/components/brand/Logo";
import { toggleFullscreen } from "./useSessionControl";
import { useEventScreen } from "./useEventScreen";

/**
 * The main screen at an event, seen by everyone in the room. It shows how many feedbacks have been received, going up by
 * one as each is submitted. Keyboard: F = full screen. The presenter's own page is /present/event/{id}/presenter.
 */
export function EventScreenProjector() {
  const { eventId: raw } = useParams<{ eventId: string }>();
  if (!/^\d{1,12}$/.test(raw) || Number(raw) < 1) notFound();
  const screen = useEventScreen(Number(raw));
  const data = screen.data;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main
      className="flex h-dvh w-screen flex-col items-center justify-center gap-[3vh] overflow-hidden bg-navy-900 px-[5vw] py-[4vh] text-center text-white"
      onDoubleClick={toggleFullscreen}
    >
      {!data ? (
        <p className="text-[2.5vh] text-navy-200">{screen.isError ? "Not connected, retrying…" : "Connecting…"}</p>
      ) : (
        <>
          <Logo tone="light" />
          <p className="max-w-[80vw] font-heading text-[3.4vh] font-bold text-navy-100">{data.event_title}</p>
          <CountView screen={data} />
        </>
      )}
      {screen.isError && data && (
        <p className="fixed top-4 left-4 rounded-full bg-danger-600 px-3 py-1 text-sm text-white">
          Not connected, retrying…
        </p>
      )}
    </main>
  );
}

/** A number that climbs one step at a time when it goes up, and bumps each time. */
export function Counter({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const [bumps, setBumps] = useState(0);
  useEffect(() => {
    if (shown === value) return;
    if (value < shown) {
      const id = setTimeout(() => setShown(value), 0); // the count was reset: no climbing down
      return () => clearTimeout(id);
    }
    const step = Math.max(1, Math.ceil((value - shown) / 20));
    const id = setTimeout(() => {
      setShown((s) => Math.min(value, s + step));
      setBumps((b) => b + 1);
    }, 140);
    return () => clearTimeout(id);
  }, [shown, value]);
  return (
    <span key={bumps} className={`${bumps > 0 ? "pop" : ""} inline-block tabular-nums ${className ?? ""}`}>
      {shown}
    </span>
  );
}

function CountView({ screen }: { screen: EventScreen }) {
  return (
    <div className="flex flex-col items-center gap-[1vh]" aria-live="polite">
      <p className="text-[4vh] text-navy-100">Feedback received</p>
      <Counter value={screen.total} className="font-heading text-[34vh] leading-none font-extrabold text-green-300" />
      <p className="text-[3vh] text-navy-200">
        {screen.total === 0
          ? "Please open the feedback link in your email and share your feedback."
          : "Thank you for sharing your feedback!"}
      </p>
    </div>
  );
}
