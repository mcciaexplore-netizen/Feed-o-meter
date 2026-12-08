"use client";

/**
 * Answers waiting to be sent (self-paced feedback). Each answer is saved in this phone's storage first, then sent.
 * If the network drops it stays queued, the screen says "Not sent yet", and sending is retried automatically
 * (with the same submission id, so the server never stores it twice). It survives closing the browser.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { participantApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { t } from "@/lib/i18n";
import { newSubmissionId } from "@/lib/participant/submission";

export interface PendingAnswer {
  slideId: string;
  answer: Record<string, unknown>;
  submissionId: string;
}

const storageKey = (sessionId: string) => `pulse:outbox:${sessionId}`;

function read(sessionId: string): PendingAnswer[] {
  try {
    const raw = window.localStorage.getItem(storageKey(sessionId));
    const list = raw ? (JSON.parse(raw) as PendingAnswer[]) : [];
    return Array.isArray(list) ? list.filter((p) => p && p.slideId && p.submissionId) : [];
  } catch {
    return []; // storage blocked: answers still go out, they just are not kept across a closed browser
  }
}

function write(sessionId: string, list: PendingAnswer[]) {
  try {
    if (list.length) window.localStorage.setItem(storageKey(sessionId), JSON.stringify(list));
    else window.localStorage.removeItem(storageKey(sessionId));
  } catch {
    /* storage blocked */
  }
}

export function useOutbox(sessionId: string, onSent: () => void) {
  const [pending, setPending] = useState<PendingAnswer[]>(() => read(sessionId));
  const [failure, setFailure] = useState<string | null>(null);
  const queue = useRef<PendingAnswer[]>(pending);
  const running = useRef<Promise<void> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(0);
  const alive = useRef(true);
  const sentCallback = useRef(onSent);
  const flushRef = useRef<() => Promise<void>>(() => Promise.resolve());
  useEffect(() => {
    sentCallback.current = onSent;
  });

  const commit = useCallback(
    (next: PendingAnswer[]) => {
      queue.current = next;
      write(sessionId, next);
      if (alive.current) setPending(next);
    },
    [sessionId],
  );

  /** Send everything queued, in order. Resolves when the queue is empty or the network is down. */
  const flush = useCallback((): Promise<void> => {
    // one send loop at a time; anyone who asks while it runs waits for the same one
    if (running.current) return running.current;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    const run = (async () => {
      while (queue.current.length) {
        const item = queue.current[0]!;
        try {
          await participantApi.submit(sessionId, {
            slide_id: item.slideId,
            answer: item.answer as never,
            client_submission_id: item.submissionId,
          });
          attempts.current = 0;
          commit(queue.current.filter((p) => p !== item));
          sentCallback.current();
        } catch (e) {
          if (!isApiError(e) || e.isNetwork || e.status >= 500 || e.code === "BAD_RESPONSE") {
            // connection down or server busy: keep it and try again, a bit slower each time
            const wait = Math.min(15_000, 2000 * 2 ** Math.min(attempts.current++, 3));
            retryTimer.current = setTimeout(() => void flushRef.current(), wait);
            return;
          }
          // the server said no (locked, closed, invalid): drop it so it cannot block the rest, and say why
          commit(queue.current.filter((p) => p !== item));
          if (alive.current) setFailure(e.userMessage || t("error.generic"));
        }
      }
    })().finally(() => {
      running.current = null;
    });
    running.current = run;
    return run;
  }, [sessionId, commit]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useEffect(() => {
    alive.current = true;
    void flush(); // anything left over from an earlier visit
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      alive.current = false;
      window.removeEventListener("online", onOnline);
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [flush]);

  /** Queue an answer (replacing an unsent one for the same slide) and start sending. */
  const send = useCallback(
    (slideId: string, answer: Record<string, unknown>) => {
      setFailure(null);
      commit([
        ...queue.current.filter((p) => p.slideId !== slideId),
        { slideId, answer, submissionId: newSubmissionId() },
      ]);
      void flush();
    },
    [commit, flush],
  );

  /** Wait until nothing is queued. Returns false if the network is still down. */
  const settle = useCallback(async () => {
    await flush();
    return queue.current.length === 0;
  }, [flush]);

  return { pending, failure, send, settle };
}
