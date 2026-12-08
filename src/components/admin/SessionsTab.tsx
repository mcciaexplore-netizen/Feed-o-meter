"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { decksApi, programsApi, sessionsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { PaceMode, Program, Session } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatDateTime, fromLocalInput, toLocalInput } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Badge, Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { SelectField, TextField, Toggle } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Table, Td, Th, errorMessage, fieldErrors, useCopy } from "./common";

const STATUS = { draft: ["Not started", "neutral"], live: ["Live", "green"], closed: ["Closed", "navy"] } as const;
export const PACE_LABEL: Record<PaceMode, string> = { presenter: "Presenter-paced", audience: "Self-paced" };

export function SessionsTab({ program }: { program: Program }) {
  const { can } = useAuth();
  const canManage = can("super_admin", "admin");
  const { copy } = useCopy();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Session | null>(null);
  const [lifecycle, setLifecycle] = useState<{ session: Session; action: "start" | "end" | "reopen" } | null>(null);
  const qc = useQueryClient();
  const change = useMutation({
    mutationFn: ({ session, action }: { session: Session; action: "start" | "end" | "reopen" }) =>
      action === "start"
        ? sessionsApi.start(session.id)
        : action === "end"
          ? sessionsApi.end(session.id)
          : sessionsApi.reopen(session.id),
    onSuccess: (_r, v) => {
      void qc.invalidateQueries({ queryKey: qk.programSessions(program.id) });
      void qc.invalidateQueries({ queryKey: qk.dashboard });
      toast(v.action === "start" ? "Open for answers" : v.action === "end" ? "Closed" : "Reopened");
      setLifecycle(null);
    },
    onError: (e) => {
      toast(errorMessage(e), "error");
      setLifecycle(null);
    },
  });
  const list = useQuery({ queryKey: qk.programSessions(program.id), queryFn: () => programsApi.sessions(program.id) });

  async function copyLinks(s: Session) {
    try {
      const links = await programsApi.links(program.id);
      const text = [
        "Name\tMobile\tLink",
        ...links.items.map((l) => `${l.full_name}\t${l.mobile}\t${l.link_url}/s/${s.id}`),
      ].join("\n");
      await copy(text, `${links.items.length} personal links to "${s.title}" copied`);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  if (list.isError) return <ErrorNotice message={errorMessage(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 p-4">
        <p className="text-sm text-ink-600">
          Each session is one run of a deck, e.g. &quot;Day 1 Feedback&quot; or &quot;Final Quiz&quot;. It gets its own
          copy of the template.
        </p>
        {canManage && <Button onClick={() => setCreating(true)}>New session</Button>}
      </div>
      {list.isPending ? (
        <div className="space-y-3 p-5">
          <Skeleton className="w-2/3" />
          <Skeleton className="w-1/2" />
        </div>
      ) : list.data.items.length === 0 ? (
        <EmptyState
          title="No sessions yet"
          body="Create a feedback or quiz session from a template."
          action={canManage && <Button onClick={() => setCreating(true)}>New session</Button>}
        />
      ) : (
        <Table>
          <thead className="border-b border-ink-100">
            <tr>
              <Th>Session</Th>
              <Th>Status</Th>
              <Th>Join code</Th>
              <Th className="text-right">Slides</Th>
              <Th className="text-right">Joined</Th>
              <Th className="text-right">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {list.data.items.map((s) => (
              <tr key={s.id}>
                <Td>
                  <span className="font-medium text-navy-900">{s.title}</span>
                  <span className="block text-xs text-ink-500">
                    {PACE_LABEL[s.pace_mode]}
                    {s.allow_walkins && " · walk-ins allowed"}
                    {s.opens_at && ` · opens ${formatDateTime(s.opens_at)}`}
                    {s.closes_at && ` · closes ${formatDateTime(s.closes_at)}`}
                  </span>
                </Td>
                <Td>
                  <Badge tone={STATUS[s.status][1]}>{STATUS[s.status][0]}</Badge>
                </Td>
                <Td>
                  <code className="font-semibold tracking-wider">{s.join_code}</code>
                </Td>
                <Td className="text-right tabular-nums">{s.slide_count}</Td>
                <Td className="text-right tabular-nums">
                  {s.participant_count}
                  {s.pace_mode === "audience" && s.completed_count > 0 && (
                    <span className="block text-xs text-ink-500">{s.completed_count} submitted</span>
                  )}
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {canManage && (
                    <Link
                      href={`/admin/decks/${s.deck_id}?session=${s.id}`}
                      className="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-navy-800 hover:bg-navy-50"
                    >
                      Edit slides
                    </Link>
                  )}
                  {canManage && (
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                      Setup
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => void copyLinks(s)}>
                    Copy links
                  </Button>
                  {canManage && (
                    <Link
                      href={`/admin/sessions/${s.id}/report`}
                      className="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-navy-800 hover:bg-navy-50"
                    >
                      Report
                    </Link>
                  )}
                  {s.pace_mode === "presenter" ? (
                    <Link
                      href={`/present/${s.id}/presenter`}
                      className="inline-flex h-8 items-center rounded-md bg-brand-500 px-3 text-sm font-medium text-white hover:bg-brand-600"
                    >
                      Present
                    </Link>
                  ) : (
                    canManage && (
                      <Button
                        size="sm"
                        variant={s.status === "draft" ? "primary" : "ghost"}
                        onClick={() =>
                          setLifecycle({
                            session: s,
                            action: s.status === "draft" ? "start" : s.status === "live" ? "end" : "reopen",
                          })
                        }
                      >
                        {s.status === "draft" ? "Open for answers" : s.status === "live" ? "Close" : "Reopen"}
                      </Button>
                    )
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <ConfirmDialog
        open={!!lifecycle}
        danger={lifecycle?.action === "end"}
        onCancel={() => setLifecycle(null)}
        onConfirm={() => lifecycle && change.mutate(lifecycle)}
        loading={change.isPending}
        title={
          lifecycle?.action === "start"
            ? `Open "${lifecycle.session.title}" for answers?`
            : lifecycle?.action === "end"
              ? `Close "${lifecycle?.session.title}"?`
              : `Reopen "${lifecycle?.session.title}"?`
        }
        body={
          lifecycle?.action === "start"
            ? "Participants can answer from their links until you close it (or until the closing time, if set)."
            : lifecycle?.action === "end"
              ? "No more answers are accepted. Phones show a thank-you message. You can reopen it later."
              : "Participants can answer again. If its join code is now used by another session, it gets a new code."
        }
        confirmLabel={
          lifecycle?.action === "start" ? "Open for answers" : lifecycle?.action === "end" ? "Close" : "Reopen"
        }
      />
      {creating && <SessionDialog program={program} session={null} onClose={() => setCreating(false)} />}
      {editing && <SessionDialog program={program} session={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function SessionDialog({ program, session, onClose }: { program: Program; session: Session | null; onClose(): void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const templates = useQuery({
    queryKey: qk.decks({ template: true }),
    queryFn: () => decksApi.list({ template: "true" }),
    enabled: !session,
  });
  const [form, setForm] = useState({
    title: session?.title ?? "",
    template_deck_id: "",
    pace_mode: (session?.pace_mode ?? "audience") as PaceMode,
    allow_walkins: session?.allow_walkins ?? false,
    results_hidden: session?.results_hidden ?? false,
    opens_at: toLocalInput(session?.opens_at),
    closes_at: toLocalInput(session?.closes_at),
  });
  const locked = !!session && session.status !== "draft";
  function pickTemplate(id: string) {
    const t = templates.data?.items.find((x) => x.id === id);
    setForm((f) => ({
      ...f,
      template_deck_id: id,
      pace_mode: t?.default_pace_mode ?? f.pace_mode,
      title:
        f.title ||
        (t?.template_category === "quiz" ? "Final Quiz" : t?.template_category === "feedback" ? "Day 1 Feedback" : ""),
    }));
  }
  const windowError =
    form.opens_at && form.closes_at && form.closes_at <= form.opens_at
      ? "Closing time must be after the opening time"
      : undefined;
  const save = useMutation({
    mutationFn: () => {
      const common = {
        title: form.title.trim(),
        allow_walkins: form.allow_walkins,
        results_hidden: form.results_hidden,
        opens_at: form.pace_mode === "audience" ? fromLocalInput(form.opens_at) : null,
        closes_at: form.pace_mode === "audience" ? fromLocalInput(form.closes_at) : null,
      };
      return session
        ? sessionsApi.update(session.id, { ...common, ...(locked ? {} : { pace_mode: form.pace_mode }) })
        : programsApi.createSession(program.id, {
            ...common,
            pace_mode: form.pace_mode,
            template_deck_id: form.template_deck_id,
          });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.programSessions(program.id) });
      void qc.invalidateQueries({ queryKey: qk.program(program.id) });
      void qc.invalidateQueries({ queryKey: qk.dashboard });
      toast(session ? "Session saved" : "Session created");
      onClose();
    },
  });
  const errs = fieldErrors(save.error);
  const valid = form.title.trim() && (session || form.template_deck_id) && !windowError;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) save.mutate();
  }
  return (
    <Dialog open onClose={onClose} title={session ? `Set up ${session.title}` : "New session"} className="max-w-lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {!session && (
          <SelectField
            label="Template"
            required
            value={form.template_deck_id}
            onChange={(e) => pickTemplate(e.target.value)}
            hint="The session gets its own copy. Editing the template later never changes this session."
          >
            <option value="">Choose a template</option>
            {templates.data?.items.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.slide_count} slides)
              </option>
            ))}
          </SelectField>
        )}
        <TextField
          label="Session title"
          required
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          error={errs.title}
          placeholder="Day 1 Feedback"
        />
        <fieldset disabled={locked} className="space-y-2">
          <legend className="text-sm font-medium text-ink-800">Pace</legend>
          {(["audience", "presenter"] as const).map((p) => (
            <label
              key={p}
              className="flex cursor-pointer items-start gap-3 rounded-lg p-3 ring-1 ring-ink-200 has-checked:bg-brand-50 has-checked:ring-brand-500"
            >
              <input
                type="radio"
                name="pace"
                className="mt-1 accent-brand-500"
                checked={form.pace_mode === p}
                onChange={() => setForm((f) => ({ ...f, pace_mode: p }))}
              />
              <span className="text-sm">
                <span className="font-medium text-navy-900">{PACE_LABEL[p]}</span>
                <span className="block text-ink-500">
                  {p === "audience"
                    ? "Participants go through the slides on their own, e.g. feedback sent after the session."
                    : "Phones follow your slides on the projector. Use for quizzes and live polls."}
                </span>
              </span>
            </label>
          ))}
          {locked && <p className="text-xs text-ink-500">The pace cannot change after the session has started.</p>}
        </fieldset>
        {form.pace_mode === "audience" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Opens"
              type="datetime-local"
              value={form.opens_at}
              onChange={(e) => setForm((f) => ({ ...f, opens_at: e.target.value }))}
              hint="Optional"
            />
            <TextField
              label="Closes"
              type="datetime-local"
              value={form.closes_at}
              onChange={(e) => setForm((f) => ({ ...f, closes_at: e.target.value }))}
              error={windowError ?? errs.closes_at}
              hint="Optional"
            />
          </div>
        )}
        <Toggle
          label="Allow walk-ins"
          hint="People not on the registration list can join with the code and are flagged in reports"
          checked={form.allow_walkins}
          onChange={(v) => setForm((f) => ({ ...f, allow_walkins: v }))}
        />
        <Toggle
          label="Hide results until I reveal them"
          hint="On the projector. You can still reveal each slide with H."
          checked={form.results_hidden}
          onChange={(v) => setForm((f) => ({ ...f, results_hidden: v }))}
        />
        {save.isError && !Object.keys(errs).length && (
          <ErrorNotice title="Not saved" message={errorMessage(save.error)} />
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!valid}>
            {session ? "Save" : "Create session"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
