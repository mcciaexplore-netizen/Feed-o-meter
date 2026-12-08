"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { trainersApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { Trainer } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Badge, Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { PageHeader } from "./AdminShell";
import { SearchInput, Table, Td, Th, errorMessage, fieldErrors } from "./common";

export function RatingValue({ value }: { value: number | null }) {
  if (value === null) return <span className="text-ink-400">No feedback yet</span>;
  const tone = value >= 4 ? "text-green-800" : value >= 3 ? "text-amber-800" : "text-danger-700";
  return (
    <span className={`font-semibold tabular-nums ${tone}`}>
      {value.toFixed(2)}
      <span className="font-normal text-ink-500"> / 5</span>
    </span>
  );
}

export function TrainersPage() {
  const { can } = useAuth();
  const canEdit = can("super_admin", "admin");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Trainer | "new" | null>(null);
  const [deleting, setDeleting] = useState<Trainer | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({
    queryKey: qk.trainers({ q }),
    queryFn: () => trainersApi.list({ q: q || undefined, page_size: 200 }),
  });
  const del = useMutation({
    mutationFn: (id: string) => trainersApi.remove(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["trainers"] });
      toast("Trainer deleted");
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
        title="Trainers"
        description="External trainers. The rating is the average of all the session rating answers across their programs."
        actions={canEdit && <Button onClick={() => setEditing("new")}>New trainer</Button>}
      />
      <Card>
        <div className="border-b border-ink-100 p-4">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Search by name or organisation"
            label="Search trainers"
            className="max-w-sm"
          />
        </div>
        {list.isError ? (
          <div className="p-4">
            <ErrorNotice message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
          </div>
        ) : list.isPending ? (
          <div className="space-y-3 p-5">
            <Skeleton className="w-2/3" />
            <Skeleton className="w-1/2" />
          </div>
        ) : list.data.items.length === 0 ? (
          <EmptyState
            title={q ? "No trainers match your search" : "No trainers yet"}
            action={canEdit && !q && <Button onClick={() => setEditing("new")}>New trainer</Button>}
          />
        ) : (
          <Table>
            <thead className="border-b border-ink-100">
              <tr>
                <Th>Trainer</Th>
                <Th>Expertise</Th>
                <Th>Contact</Th>
                <Th className="text-right">Programs</Th>
                <Th className="text-right">Average rating</Th>
                {canEdit && (
                  <Th className="text-right">
                    <span className="sr-only">Actions</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {list.data.items.map((t) => (
                <tr key={t.id}>
                  <Td>
                    <span className="font-medium text-navy-900">{t.name}</span>
                    {t.organisation && <span className="block text-xs text-ink-500">{t.organisation}</span>}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {t.expertise.length
                        ? t.expertise.map((x) => (
                            <Badge key={x} tone="navy">
                              {x}
                            </Badge>
                          ))
                        : "–"}
                    </div>
                  </Td>
                  <Td>
                    {t.email ?? "–"}
                    {t.phone && <span className="block text-xs text-ink-500">{t.phone}</span>}
                  </Td>
                  <Td className="text-right tabular-nums">{t.program_count}</Td>
                  <Td className="text-right">
                    <RatingValue value={t.average_rating} />
                  </Td>
                  {canEdit && (
                    <Td className="text-right whitespace-nowrap">
                      <Link
                        href={`/admin/trainers/${t.id}/report`}
                        aria-label={`Report for ${t.name}`}
                        className="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-navy-800 hover:bg-navy-50"
                      >
                        Report
                      </Link>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-danger-700"
                        onClick={() => setDeleting(t)}
                        aria-label={`Delete ${t.name}`}
                      >
                        Delete
                      </Button>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && <TrainerDialog trainer={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        loading={del.isPending}
        title={`Delete ${deleting?.name ?? "trainer"}?`}
        body="This cannot be undone. Trainers assigned to a program cannot be deleted."
        confirmLabel="Delete trainer"
      />
    </>
  );
}

export function TrainerDialog({
  trainer,
  onClose,
  onSaved,
}: {
  trainer: Trainer | null;
  onClose(): void;
  onSaved?(t: Trainer): void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({
    name: trainer?.name ?? "",
    email: trainer?.email ?? "",
    phone: trainer?.phone ?? "",
    organisation: trainer?.organisation ?? "",
    expertise: (trainer?.expertise ?? []).join(", "),
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        organisation: form.organisation.trim() || null,
        expertise: [
          ...new Set(
            form.expertise
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean),
          ),
        ],
      };
      return trainer ? trainersApi.update(trainer.id, body) : trainersApi.create(body);
    },
    onSuccess: (t) => {
      void qc.invalidateQueries({ queryKey: ["trainers"] });
      toast(trainer ? "Trainer saved" : "Trainer added");
      onSaved?.(t);
      onClose();
    },
  });
  const errs = fieldErrors(save.error);
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }
  return (
    <Dialog open onClose={onClose} title={trainer ? `Edit ${trainer.name}` : "New trainer"} className="max-w-lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Name" required value={form.name} onChange={set("name")} error={errs.name} autoFocus />
        <TextField label="Organisation" value={form.organisation} onChange={set("organisation")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Email" type="email" value={form.email} onChange={set("email")} error={errs.email} />
          <TextField label="Phone" type="tel" value={form.phone} onChange={set("phone")} />
        </div>
        <TextField
          label="Expertise"
          value={form.expertise}
          onChange={set("expertise")}
          hint="Separate topics with commas, e.g. Communication, Leadership"
        />
        {save.isError && !Object.keys(errs).length && (
          <ErrorNotice title="Not saved" message={errorMessage(save.error)} />
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!form.name.trim()}>
            {trainer ? "Save" : "Add trainer"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
