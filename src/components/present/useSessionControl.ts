"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { decksApi, sessionsApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { qk } from "@/lib/api/keys";
import type { ControlAction, LiveState } from "@/lib/schemas";
import { announceChange } from "@/lib/realtime/localSync";

/** Presenter actions shared by the projector window (keyboard) and the presenter view (buttons + keyboard). */
export function useSessionControl(sessionId: string, live: LiveState | null, refresh: () => void) {
  const deckId = live?.session.deck_id;
  const deck = useQuery({
    queryKey: qk.deck(deckId ?? ""),
    queryFn: () => decksApi.get(deckId!),
    enabled: !!deckId,
    staleTime: 30_000,
  });
  const slides = useMemo(() => deck.data?.slides ?? [], [deck.data]);
  const index = live?.current_slide ? slides.findIndex((s) => s.id === live.current_slide!.id) : -1;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = useCallback(
    async (action: ControlAction, slideId?: string) => {
      setBusy(true);
      setError(null);
      try {
        await sessionsApi.control(sessionId, { action, ...(slideId ? { slide_id: slideId } : {}) });
        refresh();
        announceChange(sessionId);
      } catch (e) {
        setError(isApiError(e) ? e.userMessage : "That did not work. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [sessionId, refresh],
  );

  const go = useCallback(
    (delta: 1 | -1) => {
      const target = slides[index + delta];
      if (target) void act("goto_slide", target.id);
    },
    [slides, index, act],
  );

  const state = live?.slide_state;
  return {
    slides,
    index,
    theme: deck.data?.theme.name ?? "light",
    busy,
    error,
    next: () => go(1),
    prev: () => go(-1),
    goto: (id: string) => void act("goto_slide", id),
    toggleResults: () => state && void act(state.results_visible ? "hide_results" : "show_results"),
    toggleLock: () => state && void act(state.voting_locked ? "unlock" : "lock"),
    reset: () => void act("reset_slide"),
  };
}

/** Presenter keyboard shortcuts. Ignored while typing in a field. */
export function usePresenterKeys(
  handlers: Partial<Record<"next" | "prev" | "results" | "lock" | "qr" | "fullscreen" | "timer", () => void>>,
) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const map: Record<string, keyof typeof handlers> = {
        ArrowRight: "next",
        ArrowDown: "next",
        PageDown: "next",
        " ": "next",
        ArrowLeft: "prev",
        ArrowUp: "prev",
        PageUp: "prev",
        h: "results",
        H: "results",
        l: "lock",
        L: "lock",
        q: "qr",
        Q: "qr",
        f: "fullscreen",
        F: "fullscreen",
        t: "timer",
        T: "timer",
      };
      const name = map[e.key];
      const fn = name && handlers[name];
      if (fn) {
        e.preventDefault();
        fn();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handlers]);
}

export function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}
