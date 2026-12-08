"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { decksApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { Deck, PaceMode } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Badge, Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { PageHeader } from "./AdminShell";
import { PACE_LABEL } from "./SessionsTab";
import { errorMessage, fieldErrors } from "./common";

const CATEGORY_LABEL = { feedback: "Feedback", quiz: "Quiz", other: "Other" } as const;

export function TemplatesPage() {
  const { can } = useAuth();
  const canManage = can("super_admin", "admin");
  const qc = useQueryClient();
  const toast = useToast();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Deck | null>(null);
  const list = useQuery({ queryKey: qk.decks({ template: true }), queryFn: () => decksApi.list({ template: "true" }) });
  const duplicate = useMutation({
    mutationFn: (d: Deck) => decksApi.duplicate(d.id, { is_template: true }),
    onSuccess: (copy) => {
      void qc.invalidateQueries({ queryKey: ["decks"] });
      toast("Template duplicated");
      router.push(`/admin/decks/${copy.id}`);
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const remove = useMutation({
    mutationFn: (d: Deck) => decksApi.remove(d.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["decks"] });
      toast("Template deleted");
      setDeleting(null);
    },
    onError: (e) => {
      toast(errorMessage(e), "error");
      setDeleting(null);
    },
  });

  return (
    <>
      <PageHeader
        title="Templates"
        description="Ready-made decks. A session always gets its own copy, so editing a template never changes past results."
        actions={canManage && <Button onClick={() => setCreating(true)}>New template</Button>}
      />
      {list.isError ? (
        <ErrorNotice message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="space-y-3 p-5">
              <Skeleton className="w-2/3" />
              <Skeleton className="w-1/3" />
            </Card>
          ))}
        </div>
      ) : list.data.items.length === 0 ? (
        <Card>
          <EmptyState
            title="No templates yet"
            body="Create a feedback form or a quiz you can reuse across programs."
            action={canManage && <Button onClick={() => setCreating(true)}>New template</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {list.data.items.map((t) => (
            <Card key={t.id} className="flex flex-col p-5">
              <div className="flex flex-wrap gap-2">
                {t.template_category && (
                  <Badge tone={t.template_category === "quiz" ? "amber" : "green"}>
                    {CATEGORY_LABEL[t.template_category]}
                  </Badge>
                )}
                {t.default_pace_mode && <Badge>{PACE_LABEL[t.default_pace_mode]}</Badge>}
                <Badge tone="navy">{t.theme.name === "navy" ? "Navy theme" : "Light theme"}</Badge>
              </div>
              <h2 className="mt-3 text-lg font-semibold text-navy-900">
                <Link href={`/admin/decks/${t.id}`} className="hover:underline">
                  {t.title}
                </Link>
              </h2>
              {t.description && <p className="mt-1 text-sm text-ink-600">{t.description}</p>}
              <p className="mt-3 text-sm text-ink-500">
                {t.slide_count} slide{t.slide_count === 1 ? "" : "s"} · used by {t.session_count} session
                {t.session_count === 1 ? "" : "s"} · updated {formatDate(t.updated_at)}
              </p>
              {canManage && (
                <div className="mt-auto flex gap-1 pt-4">
                  <Link
                    href={`/admin/decks/${t.id}`}
                    className="inline-flex h-8 items-center rounded-md bg-brand-500 px-3 text-sm font-medium text-white hover:bg-brand-600"
                  >
                    Edit slides
                  </Link>
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={duplicate.isPending && duplicate.variables?.id === t.id}
                    onClick={() => duplicate.mutate(t)}
                  >
                    Duplicate
                  </Button>
                  <Button size="sm" variant="ghost" className="text-danger-700" onClick={() => setDeleting(t)}>
                    Delete
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {creating && (
        <NewTemplateDialog onClose={() => setCreating(false)} onCreated={(id) => router.push(`/admin/decks/${id}`)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
        loading={remove.isPending}
        title={`Delete "${deleting?.title ?? ""}"?`}
        body="Sessions already created from it keep their own copy and their results. This cannot be undone."
        confirmLabel="Delete template"
      />
    </>
  );
}

function NewTemplateDialog({ onClose, onCreated }: { onClose(): void; onCreated(id: string): void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    title: "",
    description: "",
    template_category: "feedback" as "feedback" | "quiz" | "other",
    default_pace_mode: "audience" as PaceMode,
    theme: "light" as "light" | "navy",
  });
  const create = useMutation({
    mutationFn: () =>
      decksApi.create({
        title: form.title.trim(),
        description: form.description.trim() || null,
        is_template: true,
        template_category: form.template_category,
        default_pace_mode: form.default_pace_mode,
        theme: { name: form.theme, show_client_logo: true },
      }),
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: ["decks"] });
      onCreated(d.id);
    },
  });
  const errs = fieldErrors(create.error);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (form.title.trim()) create.mutate();
  }
  return (
    <Dialog open onClose={onClose} title="New template" className="max-w-lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <TextField
          label="Title"
          required
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          error={errs.title}
          autoFocus
        />
        <TextAreaField
          label="Description"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          className="min-h-16"
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Kind"
            value={form.template_category}
            onChange={(e) => {
              const v = e.target.value as typeof form.template_category;
              setForm((f) => ({
                ...f,
                template_category: v,
                default_pace_mode: v === "quiz" ? "presenter" : v === "feedback" ? "audience" : f.default_pace_mode,
                theme: v === "quiz" ? "navy" : f.theme,
              }));
            }}
          >
            <option value="feedback">Feedback</option>
            <option value="quiz">Quiz</option>
            <option value="other">Other</option>
          </SelectField>
          <SelectField
            label="Usual pace"
            value={form.default_pace_mode}
            onChange={(e) => setForm((f) => ({ ...f, default_pace_mode: e.target.value as PaceMode }))}
          >
            <option value="audience">Self-paced</option>
            <option value="presenter">Presenter-paced</option>
          </SelectField>
          <SelectField
            label="Theme"
            value={form.theme}
            onChange={(e) => setForm((f) => ({ ...f, theme: e.target.value as "light" | "navy" }))}
          >
            <option value="light">Light</option>
            <option value="navy">Navy</option>
          </SelectField>
        </div>
        {create.isError && !Object.keys(errs).length && (
          <ErrorNotice title="Not created" message={errorMessage(create.error)} />
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending} disabled={!form.title.trim()}>
            Create and add slides
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
