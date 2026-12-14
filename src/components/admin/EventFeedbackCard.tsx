"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { decksApi, eventFeedbackApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { isMockEnabled } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import type { Program } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader, Skeleton } from "@/components/ui/Card";
import { SelectField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "./common";

/**
 * The feedback form behind the emailed links of this program's MCCIA event. The Development Team sends the links and
 * keeps the answers; the questions are managed here. Publishing copies a template into a numbered form.
 */
export function EventFeedbackCard({ program }: { program: Program }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const canPublish = can("super_admin", "admin");
  const setup = useQuery({ queryKey: qk.eventFeedback(program.id), queryFn: () => eventFeedbackApi.get(program.id) });
  const templates = useQuery({
    queryKey: qk.decks({ template: true }),
    queryFn: () => decksApi.list({ template: "true" }),
    enabled: canPublish,
  });
  const choices = (templates.data?.items ?? []).filter((d) => d.template_category === "feedback");
  const [picked, setPicked] = useState("");
  const deckId = picked || setup.data?.form?.source_deck_id || choices[0]?.id || "";

  const publish = useMutation({
    mutationFn: () => eventFeedbackApi.publish(program.id, deckId),
    onSuccess: (s) => {
      qc.setQueryData(qk.eventFeedback(program.id), s);
      toast("Feedback form published");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  const form = setup.data?.form ?? null;
  const eventId = setup.data?.event_id ?? null;
  return (
    <Card>
      <CardHeader
        title="Emailed feedback form"
        description="Participants get a link by email from the MCCIA events system. This is the form they see."
        actions={form ? <Badge tone="green">Published</Badge> : <Badge>Not published</Badge>}
      />
      <div className="space-y-4 p-5 text-sm">
        {!setup.data ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <>
            <p className="text-ink-700">
              MCCIA event ID:{" "}
              {eventId ? (
                <strong className="font-heading tracking-wide">{eventId}</strong>
              ) : (
                <span className="font-medium text-amber-800">
                  not set. Edit the program and enter the numeric event ID (for example 2868).
                </span>
              )}
            </p>
            {eventId && (
              <p className="rounded-lg bg-ink-50 p-3 break-all text-ink-600">
                Link format: <code>/{eventId}/&lt;participant id&gt;?token=…</code>
              </p>
            )}
            {eventId && (
              <div className="space-y-2 rounded-lg bg-navy-50 p-3">
                <p className="font-medium text-navy-900">Main screen at the event</p>
                <p className="text-ink-600">
                  Shows everyone in the room how many feedbacks have come in, going up by one for each. The
                  presenter&apos;s page shows the same number and how many answered each question.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/present/event/${eventId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center rounded-full bg-navy-900 px-3.5 text-sm font-medium text-white hover:bg-navy-800"
                  >
                    Open the main screen
                  </a>
                  <Link
                    href={`/present/event/${eventId}/presenter`}
                    className="inline-flex h-8 items-center rounded-full bg-white px-3.5 text-sm font-medium text-navy-900 ring-1 ring-ink-300 ring-inset hover:bg-ink-50"
                  >
                    Presenter&apos;s page
                  </Link>
                </div>
              </div>
            )}
            {form && (
              <div>
                <p className="font-medium text-ink-900">{form.title}</p>
                <p className="text-ink-600">
                  {form.question_count} numbered question{form.question_count === 1 ? "" : "s"} on {form.screens.length}{" "}
                  screens · published {formatDateTime(form.published_at)}
                </p>
                <ol className="mt-3 max-h-56 list-decimal space-y-1 overflow-y-auto pl-5 text-ink-700">
                  {form.screens.map((s) => (
                    <li key={s.screen_id}>
                      {s.slide.title || s.slide.type}
                      <span className="ml-2 text-xs text-ink-500">
                        {s.statement_question_ids
                          ? `ids ${Object.values(s.statement_question_ids).join(", ")}`
                          : `id ${s.question_id}`}
                        {s.required ? " · required" : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {canPublish && eventId && (
              <div className="space-y-3 border-t border-ink-100 pt-4">
                <SelectField label="Template" value={deckId} onChange={(e) => setPicked(e.target.value)}>
                  {choices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </SelectField>
                <Button block loading={publish.isPending} disabled={!deckId} onClick={() => publish.mutate()}>
                  {form ? "Publish again" : "Publish form"}
                </Button>
                {form && (
                  <p className="text-xs text-ink-500">
                    Publishing again keeps the numbers of questions that are still in the template, so answers already
                    saved stay correct. A removed question&apos;s number is never reused.
                  </p>
                )}
              </div>
            )}
            {isMockEnabled() && form && (
              <p className="text-xs text-ink-500">
                Test it: open the{" "}
                <Link className="text-brand-600 underline" href="/dev">
                  Dev tools
                </Link>{" "}
                page and use the emailed-link test links.
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
