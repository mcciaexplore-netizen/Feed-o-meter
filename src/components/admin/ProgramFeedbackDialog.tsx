"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { decksApi, eventFeedbackApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { formatDateTime } from "@/lib/format";
import type { Program } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "./common";

/**
 * Choose the feedback template of one program (one MCCIA event), see its questions, edit them, and publish them to the
 * emailed link of that event. Opened from the Programs table.
 */
export function ProgramFeedbackDialog({
  program,
  onClose,
}: {
  program: Pick<Program, "id" | "title">;
  onClose: () => void;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const setup = useQuery({ queryKey: qk.eventFeedback(program.id), queryFn: () => eventFeedbackApi.get(program.id) });
  const templates = useQuery({
    queryKey: qk.decks({ template: true }),
    queryFn: () => decksApi.list({ template: "true" }),
    refetchOnMount: "always", // coming back from the editor: the template just changed
  });
  const choices = (templates.data?.items ?? []).filter((d) => d.template_category === "feedback");
  const [picked, setPicked] = useState("");
  const form = setup.data?.form ?? null;
  const eventId = setup.data?.event_id ?? null;
  const deckId = picked || form?.source_deck_id || choices[0]?.id || "";
  const chosen = choices.find((d) => d.id === deckId);
  // the template was edited after the form was published: the people filling the form still see the old questions
  const changedSince =
    !!form &&
    !!chosen &&
    form.source_deck_id === chosen.id &&
    Date.parse(chosen.updated_at) > Date.parse(form.published_at);

  const publish = useMutation({
    mutationFn: () => eventFeedbackApi.publish(program.id, deckId),
    onSuccess: (s) => {
      qc.setQueryData(qk.eventFeedback(program.id), s);
      void qc.invalidateQueries({ queryKey: ["programs"] });
      toast("Feedback form published");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const copy = useMutation({
    mutationFn: () =>
      decksApi.duplicate(deckId, {
        title: `${chosen?.title ?? "Feedback"} - ${program.title}`.slice(0, 200),
        is_template: true,
      }),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ["decks"] });
      setPicked(c.id);
      toast("A copy was made for this event. Edit its questions, then publish.");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Feedback questions"
      description={program.title}
      className="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button loading={publish.isPending} disabled={!deckId || !eventId} onClick={() => publish.mutate()}>
            {form ? "Publish again" : "Publish form"}
          </Button>
        </>
      }
    >
      {!setup.data || !templates.data ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <div className="space-y-4 text-sm">
          {!eventId && (
            <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
              This program has no MCCIA event ID yet, so there is no emailed link to put the questions on.{" "}
              <Link className="underline" href={`/admin/programs/${program.id}`}>
                Open the program
              </Link>{" "}
              and enter the numeric event ID.
            </p>
          )}

          <SelectField label="Template" value={deckId} onChange={(e) => setPicked(e.target.value)}>
            {choices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </SelectField>
          {changedSince && (
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-900">
              This template was changed after the form was published. Press <strong>Publish again</strong> so
              participants see the new questions.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/admin/decks/${deckId}?program=${encodeURIComponent(program.id)}`}
              aria-disabled={!deckId}
              className="inline-flex h-9 items-center rounded-full bg-white px-4 text-sm font-medium text-navy-900 ring-1 ring-ink-300 ring-inset hover:bg-ink-50"
            >
              Edit questions
            </Link>
            <Button size="sm" variant="ghost" loading={copy.isPending} disabled={!deckId} onClick={() => copy.mutate()}>
              Make a separate copy for this event
            </Button>
          </div>
          <p className="text-xs text-ink-500">
            Editing changes the template itself, so every event that uses it gets the new questions the next time it is
            published. To change the questions for this event only, make a separate copy first.
          </p>

          <div className="border-t border-ink-100 pt-3">
            {form ? (
              <>
                <p className="font-medium text-ink-900">Now on the emailed link: {form.title}</p>
                <p className="text-ink-600">
                  {form.question_count} numbered question{form.question_count === 1 ? "" : "s"} · published{" "}
                  {formatDateTime(form.published_at)}
                </p>
                <ol className="mt-2 max-h-48 list-decimal space-y-1 overflow-y-auto pl-5 text-ink-700">
                  {form.screens.map((s) => (
                    <li key={s.screen_id}>{s.slide.title || s.slide.type}</li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="text-ink-600">
                No form is on the emailed link yet. Choose a template and press Publish form.
              </p>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
