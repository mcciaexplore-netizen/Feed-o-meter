"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { programsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { checkRows, toSyncItems } from "@/lib/import/participants";
import type { Program } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "./common";

/** Add one person to a program by hand: the backup when the registration portal is not connected. */
export function AddParticipantDialog({
  program,
  existing,
  onClose,
}: {
  program: Program;
  existing: { name: string; mobile: string }[];
  onClose(): void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({ name: "", mobile: "", email: "", code: "", dept: "", role: "" });
  const [problem, setProblem] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useMutation({
    mutationFn: (item: ReturnType<typeof toSyncItems>[number]) =>
      programsApi.syncParticipants(program.id, { participants: [item], remove_missing: false }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: qk.programParticipants(program.id) });
      void qc.invalidateQueries({ queryKey: qk.program(program.id) });
      toast(res.created ? `${form.name.trim()} added` : `${form.name.trim()} was already listed: details updated`);
      onClose();
    },
    onError: (e) => setProblem(errorMessage(e)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    // the same checks as the Excel import, so a person added by hand and a person imported are treated alike
    const checked = checkRows(
      [
        ["Name", "Mobile", "Email", "Employee code", "Department", "Designation"],
        [form.name, form.mobile, form.email, form.code, form.dept, form.role],
      ],
      existing,
    );
    const row = checked.rows[0];
    if (!row || row.status === "error") return setProblem(row?.note ?? checked.fileProblem ?? "Check the details.");
    save.mutate(toSyncItems([row])[0]!);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add a participant"
      description="They get their own link, like everyone else. Several people can share one mobile number."
    >
      <form onSubmit={submit} className="space-y-3" noValidate>
        <TextField label="Full name" required value={form.name} onChange={set("name")} autoFocus autoComplete="off" />
        <TextField
          label="Mobile number"
          required
          value={form.mobile}
          onChange={set("mobile")}
          inputMode="tel"
          hint="Any format, for example 98765 43210 or +91 98765 43210"
          autoComplete="off"
        />
        <TextField label="Email (optional)" type="email" value={form.email} onChange={set("email")} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Employee code (optional)" value={form.code} onChange={set("code")} />
          <TextField label="Department (optional)" value={form.dept} onChange={set("dept")} />
        </div>
        <TextField label="Designation (optional)" value={form.role} onChange={set("role")} />
        {problem && (
          <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
            {problem}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Add participant
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
