"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { decksApi, slidesApi } from "@/lib/api";
import { ApiError, isApiError } from "@/lib/api/errors";
import type { DeckWithSlides, Slide, SlideType } from "@/lib/schemas";
import { FormFieldMeta } from "@/lib/schemas/slides";
import { OPTION_RULES } from "@/lib/slides/defaults";

/** An option being edited. `key` is stable on the client; `id` is set once the server has stored it. */
export interface DraftOption {
  key: string;
  id?: string;
  label: string;
  image_url: string | null;
  is_correct: boolean;
  meta: Record<string, unknown>;
}
export type DraftSlide = Omit<Slide, "options"> & { options: DraftOption[] };
export type SaveState =
  { kind: "saved" } | { kind: "saving" } | { kind: "waiting"; message: string } | { kind: "error"; message: string };

const SAVE_DELAY = 700;
let keySeq = 0;
export const newKey = () => `k${Date.now().toString(36)}${(keySeq++).toString(36)}`;

export function toDraft(s: Slide): DraftSlide {
  return {
    ...s,
    options: s.options.map((o) => ({
      key: o.id,
      id: o.id,
      label: o.label,
      image_url: o.image_url,
      is_correct: o.is_correct,
      meta: o.meta,
    })),
  };
}

/** Problems that mean "not finished yet": the slide is not sent until they are fixed. */
export function draftProblem(s: DraftSlide): string | null {
  const rule = OPTION_RULES[s.type];
  if (rule) {
    if (s.options.length < rule.min) return `Add at least ${rule.min} ${rule.noun}${rule.min > 1 ? "s" : ""}`;
    if (rule.kind !== "form_field") {
      const empty = s.options.findIndex((o) => !o.label.trim());
      if (empty >= 0) return `Fill in ${rule.noun} ${empty + 1} to save`;
    } else {
      const bad = s.options.findIndex((o) => !o.label.trim());
      if (bad >= 0) return `Name field ${bad + 1} to save`;
      const dd = s.options.findIndex((o) => {
        const m = FormFieldMeta.safeParse(o.meta);
        return m.success && m.data.field_type === "dropdown" && m.data.choices.filter((c) => c.trim()).length < 2;
      });
      if (dd >= 0) return `Give the dropdown in field ${dd + 1} at least 2 choices`;
    }
  }
  if (s.type === "quiz_select" && !s.options.some((o) => o.is_correct)) return "Mark the correct answer to save";
  return null;
}

function bodyOf(s: DraftSlide) {
  return {
    title: s.title,
    description: s.description,
    image_url: s.image_url,
    layout: s.layout,
    settings: s.settings,
    speaker_notes: s.speaker_notes,
    time_limit_sec: s.time_limit_sec,
    ...(OPTION_RULES[s.type]
      ? {
          options: s.options.map((o) => ({
            ...(o.id ? { id: o.id } : {}),
            label: o.label,
            image_url: o.image_url,
            is_correct: o.is_correct,
            meta: o.meta,
          })),
        }
      : {}),
  };
}

export function useDeckEditor(deck: DeckWithSlides) {
  const [slides, setSlides] = useState<DraftSlide[]>(() => deck.slides.map(toDraft));
  const [selectedId, setSelectedId] = useState<string | null>(deck.slides[0]?.id ?? null);
  const [save, setSave] = useState<SaveState>({ kind: "saved" });
  const slidesRef = useRef(slides);
  useLayoutEffect(() => {
    slidesRef.current = slides;
  }, [slides]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const revs = useRef(new Map<string, number>());
  const inFlight = useRef(0);
  const flushRef = useRef<(id: string) => Promise<void>>(async () => {});

  const replaceSlide = useCallback((s: DraftSlide) => setSlides((all) => all.map((x) => (x.id === s.id ? s : x))), []);

  const flush = useCallback(
    async (id: string) => {
      timers.current.delete(id);
      const draft = slidesRef.current.find((s) => s.id === id);
      if (!draft) return;
      const problem = draftProblem(draft);
      if (problem) {
        setSave({ kind: "waiting", message: problem });
        return;
      }
      const sentRev = revs.current.get(id) ?? 0;
      const sentKeys = draft.options.map((o) => o.key);
      inFlight.current += 1;
      setSave({ kind: "saving" });
      try {
        const saved = await slidesApi.update(id, bodyOf(draft));
        const now = slidesRef.current.find((s) => s.id === id);
        if (now) {
          if ((revs.current.get(id) ?? 0) === sentRev) {
            // nothing changed while saving: take the server's version (keeps our option keys)
            const fresh = toDraft(saved);
            fresh.options = fresh.options.map((o, i) => ({ ...o, key: sentKeys[i] ?? o.key }));
            replaceSlide(fresh);
          } else {
            // the user kept typing: only learn the ids of options we sent
            const idByKey = new Map(sentKeys.map((k, i) => [k, saved.options[i]?.id]));
            replaceSlide({ ...now, options: now.options.map((o) => (o.id ? o : { ...o, id: idByKey.get(o.key) })) });
          }
        }
        inFlight.current -= 1;
        if (inFlight.current === 0 && timers.current.size === 0) setSave({ kind: "saved" });
      } catch (e) {
        inFlight.current -= 1;
        const err = isApiError(e) ? e : new ApiError("INTERNAL_ERROR", "Not saved", 500);
        if (err.isNetwork) {
          setSave({ kind: "error", message: "Not saved: no connection. Retrying…" });
          timers.current.set(
            id,
            setTimeout(() => void flushRef.current(id), 3000),
          );
        } else {
          setSave({ kind: "error", message: `Not saved: ${err.details?.fields?.[0]?.message ?? err.userMessage}` });
        }
      }
    },
    [replaceSlide],
  );

  useLayoutEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const schedule = useCallback(
    (id: string) => {
      const t = timers.current.get(id);
      if (t) clearTimeout(t);
      timers.current.set(
        id,
        setTimeout(() => void flush(id), SAVE_DELAY),
      );
      setSave((s) => (s.kind === "saving" ? s : { kind: "saving" }));
    },
    [flush],
  );

  /** Edit the selected slide locally (preview updates at once) and autosave shortly after. */
  const update = useCallback(
    (id: string, patch: Partial<DraftSlide> | ((s: DraftSlide) => Partial<DraftSlide>)) => {
      setSlides((all) =>
        all.map((s) => (s.id === id ? { ...s, ...(typeof patch === "function" ? patch(s) : patch) } : s)),
      );
      revs.current.set(id, (revs.current.get(id) ?? 0) + 1);
      schedule(id);
    },
    [schedule],
  );

  const flushAll = useCallback(async () => {
    const ids = [...timers.current.keys()];
    for (const id of ids) {
      clearTimeout(timers.current.get(id));
      await flush(id);
    }
  }, [flush]);

  const run = useCallback(async <T>(fn: () => Promise<T>): Promise<T | null> => {
    setSave({ kind: "saving" });
    try {
      const r = await fn();
      setSave({ kind: "saved" });
      return r;
    } catch (e) {
      setSave({ kind: "error", message: `Not saved: ${isApiError(e) ? e.userMessage : "please try again"}` });
      return null;
    }
  }, []);

  const changeType = useCallback(
    async (id: string, type: SlideType) => {
      await flushAll();
      const saved = await run(() => slidesApi.update(id, { type }));
      if (saved) replaceSlide(toDraft(saved));
    },
    [flushAll, run, replaceSlide],
  );

  const addSlide = useCallback(
    async (type: SlideType) => {
      await flushAll();
      const at = selectedId ? slidesRef.current.findIndex((s) => s.id === selectedId) + 1 : slidesRef.current.length;
      const created = await run(() => slidesApi.create(deck.id, { type, position: at }));
      if (created) {
        setSlides((all) => {
          const next = [...all];
          next.splice(at, 0, toDraft(created));
          return next.map((s, i) => ({ ...s, position: i }));
        });
        setSelectedId(created.id);
      }
    },
    [deck.id, flushAll, run, selectedId],
  );

  const duplicateSlide = useCallback(
    async (id: string) => {
      await flushAll();
      const copy = await run(() => slidesApi.duplicate(id));
      if (copy) {
        setSlides((all) => {
          const i = all.findIndex((s) => s.id === id);
          const next = [...all];
          next.splice(i + 1, 0, toDraft(copy));
          return next.map((s, j) => ({ ...s, position: j }));
        });
        setSelectedId(copy.id);
      }
    },
    [flushAll, run],
  );

  /** Returns an error message, or null when deleted. */
  const deleteSlide = useCallback(async (id: string): Promise<string | null> => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    try {
      await slidesApi.remove(id);
    } catch (e) {
      return isApiError(e) ? e.userMessage : "Could not delete the slide.";
    }
    setSlides((all) => {
      const i = all.findIndex((s) => s.id === id);
      const next = all.filter((s) => s.id !== id).map((s, j) => ({ ...s, position: j }));
      setSelectedId(next[Math.min(i, next.length - 1)]?.id ?? null);
      return next;
    });
    setSave({ kind: "saved" });
    return null;
  }, []);

  const reorder = useCallback(
    async (ids: string[]) => {
      const before = slidesRef.current;
      setSlides(ids.map((id, i) => ({ ...before.find((s) => s.id === id)!, position: i })));
      const ok = await run(() => decksApi.reorder(deck.id, ids));
      if (!ok) setSlides(before);
    },
    [deck.id, run],
  );

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (timers.current.size || inFlight.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const selected = slides.find((s) => s.id === selectedId) ?? null;
  return {
    slides,
    selected,
    selectedId,
    setSelectedId,
    save,
    update,
    changeType,
    addSlide,
    duplicateSlide,
    deleteSlide,
    reorder,
    flushAll,
  };
}
