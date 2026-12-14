"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { eventFeedbackApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { useAuth } from "@/lib/auth/AuthProvider";
import { errorMessage } from "@/components/admin/common";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useEventScreen } from "./useEventScreen";

/**
 * The presenter's side of the main screen at an event: the live number of feedbacks and how many answered each
 * question, as they come in. Works on a phone or a laptop.
 */
export function EventScreenControl() {
  const { eventId: raw } = useParams<{ eventId: string }>();
  if (!/^\d{1,12}$/.test(raw) || Number(raw) < 1) notFound();
  const eventId = Number(raw);
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const screen = useEventScreen(eventId);
  const [confirmReset, setConfirmReset] = useState(false);

  const reset = useMutation({
    mutationFn: () => eventFeedbackApi.resetScreen(eventId),
    onSuccess: (data) => {
      qc.setQueryData(qk.eventScreen(eventId), data);
      setConfirmReset(false);
      toast("The count is back to zero");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const data = screen.data;

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-4 py-6">
      <div className="flex items-center justify-between">
        <Logo />
        <Link href="/admin" className="text-sm text-ink-600 underline-offset-2 hover:underline">
          Admin
        </Link>
      </div>
      {!data ? (
        <p className="text-ink-600">{screen.isError ? "Not connected, retrying…" : "Loading…"}</p>
      ) : (
        <>
          <div>
            <p className="text-sm text-ink-500">Main screen for</p>
            <h1 className="text-xl font-bold text-navy-900">{data.event_title}</h1>
          </div>
          <div className="rounded-2xl bg-navy-900 p-5 text-center text-white" aria-live="polite">
            <p className="text-sm text-navy-200">Feedback received</p>
            <p className="font-heading text-7xl leading-tight font-extrabold text-green-300 tabular-nums">
              {data.total}
            </p>
          </div>

          <section aria-label="Answers per question">
            <h2 className="mb-2 text-sm font-medium text-ink-800">Answers per question</h2>
            {data.questions.length === 0 ? (
              <p className="text-sm text-ink-500">The questions appear here once the feedback form is published.</p>
            ) : (
              <ol className="divide-y divide-ink-100 rounded-2xl bg-white ring-1 ring-ink-200">
                {data.questions.map((q, i) => (
                  <li key={q.question_id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="mr-2 text-ink-400">Q{i + 1}</span>
                      {q.label}
                    </span>
                    <span className="font-bold text-navy-900 tabular-nums">{q.count}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <div className="flex flex-wrap gap-3">
            <a
              href={`/present/event/${eventId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center rounded-full bg-navy-900 px-5 text-sm font-medium text-white hover:bg-navy-800"
            >
              Open the main screen
            </a>
            {can("super_admin", "admin") && (
              <Button variant="secondary" onClick={() => setConfirmReset(true)}>
                Start the count again
              </Button>
            )}
          </div>
          <p className="text-xs text-ink-500">
            Open the main screen on the laptop that is connected to the projector, then press F for full screen. The
            number goes up by one as each feedback is submitted. It counts feedbacks sent through this app.
          </p>
        </>
      )}
      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Start the count again?"
        description="The number on the main screen goes back to zero. The feedback itself, kept by the MCCIA events system, is not touched. Use this after testing, before the event."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={reset.isPending} onClick={() => reset.mutate()}>
              Start again from zero
            </Button>
          </>
        }
      />
    </main>
  );
}
