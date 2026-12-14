"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { programsApi, trainersApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { ProgramStatus, type Program, type TrainerRole } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { TrainerDialog } from "./TrainersPage";
import { PROGRAM_STATUS_LABEL } from "./programUi";
import { errorMessage, fieldErrors } from "./common";

type TrainerPick = { trainer_id: string; role: TrainerRole };

/** Edit a program. Programs are not made by hand: they arrive from the MCCIA events system (Sync). */
export function ProgramDialog({ program, onClose }: { program: Program; onClose(): void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const trainers = useQuery({
    queryKey: qk.trainers({ all: true }),
    queryFn: () => trainersApi.list({ page_size: 200 }),
  });
  const [newTrainer, setNewTrainer] = useState(false);
  const [form, setForm] = useState({
    title: program.title,
    external_program_id: program.external_program_id ?? "",
    start_date: program.start_date,
    end_date: program.end_date,
    venue: program.venue ?? "",
    delivery_mode: program.delivery_mode,
    status: program.status,
  });
  const [picks, setPicks] = useState<TrainerPick[]>(
    program.trainers.map((t) => ({ trainer_id: t.trainer_id, role: t.role })),
  );
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const dateError =
    form.start_date && form.end_date && form.end_date < form.start_date
      ? "End date must be on or after the start date"
      : undefined;

  const save = useMutation({
    mutationFn: () => {
      const body = {
        title: form.title.trim(),
        external_program_id: form.external_program_id.trim() || null,
        // programs no longer have a company; a program that already has one keeps it
        company_id: program.company_id,
        start_date: form.start_date,
        end_date: form.end_date,
        venue: form.venue.trim() || null,
        delivery_mode: form.delivery_mode as Program["delivery_mode"],
        status: form.status as Program["status"],
        show_client_logo: program.show_client_logo,
        trainers: picks.filter((p) => p.trainer_id),
      };
      return programsApi.update(program.id, body);
    },
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ["programs"] });
      void qc.invalidateQueries({ queryKey: qk.program(p.id) });
      void qc.invalidateQueries({ queryKey: qk.dashboard });
      toast("Program saved");
      onClose();
    },
  });
  const errs = fieldErrors(save.error);
  const valid = form.title.trim() && form.start_date && form.end_date && !dateError;
  const usedTrainers = new Set(picks.map((p) => p.trainer_id));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) save.mutate();
  }

  return (
    <>
      <Dialog open onClose={onClose} title="Edit program" className="max-w-2xl">
        <form onSubmit={submit} className="space-y-4" noValidate>
          {program.external_program_id && (
            <p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              This program comes from the MCCIA website. The title, dates, venue, delivery and status are refreshed from
              the website at every Sync, so a change made here to those is overwritten. Change them on the website
              instead.
            </p>
          )}
          <TextField
            label="Program title"
            required
            value={form.title}
            onChange={set("title")}
            error={errs.title}
            placeholder="Effective Communication"
            autoFocus
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Start date"
              type="date"
              required
              value={form.start_date}
              onChange={set("start_date")}
              error={errs.start_date}
            />
            <TextField
              label="End date"
              type="date"
              required
              value={form.end_date}
              onChange={set("end_date")}
              error={dateError ?? errs.end_date}
            />
          </div>
          <TextField label="Venue" value={form.venue} onChange={set("venue")} placeholder="MCCIA Trade Tower, Pune" />
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField label="Delivery" value={form.delivery_mode} onChange={set("delivery_mode")}>
              <option value="in_person">In person</option>
              <option value="online">Online</option>
            </SelectField>
            <SelectField label="Status" value={form.status} onChange={set("status")}>
              {ProgramStatus.options.map((s) => (
                <option key={s} value={s}>
                  {PROGRAM_STATUS_LABEL[s]}
                </option>
              ))}
            </SelectField>
            <TextField
              label="MCCIA event ID"
              value={form.external_program_id}
              onChange={set("external_program_id")}
              error={errs.external_program_id}
              hint="Digits only, for example 2868. It is the event ID in the emailed feedback links."
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink-800">Trainers</legend>
            {picks.length === 0 && <p className="text-sm text-ink-500">No trainer assigned yet.</p>}
            {picks.map((p, i) => (
              <div key={i} className="flex flex-wrap items-end gap-2">
                <SelectField
                  label={`Trainer ${i + 1}`}
                  hideLabel
                  wrapperClassName="min-w-48 flex-1"
                  value={p.trainer_id}
                  onChange={(e) =>
                    setPicks((all) => all.map((x, j) => (j === i ? { ...x, trainer_id: e.target.value } : x)))
                  }
                >
                  <option value="">Choose a trainer</option>
                  {trainers.data?.items
                    .filter((t) => t.id === p.trainer_id || !usedTrainers.has(t.id))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </SelectField>
                <SelectField
                  label={`Role of trainer ${i + 1}`}
                  hideLabel
                  wrapperClassName="w-40"
                  value={p.role}
                  onChange={(e) =>
                    setPicks((all) => all.map((x, j) => (j === i ? { ...x, role: e.target.value as TrainerRole } : x)))
                  }
                >
                  <option value="lead">Lead trainer</option>
                  <option value="co_trainer">Co-trainer</option>
                </SelectField>
                <Button
                  variant="ghost"
                  onClick={() => setPicks((all) => all.filter((_, j) => j !== i))}
                  aria-label={`Remove trainer ${i + 1}`}
                >
                  Remove
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setPicks((all) => [...all, { trainer_id: "", role: all.length ? "co_trainer" : "lead" }])
                }
              >
                Add trainer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setNewTrainer(true)}>
                New trainer
              </Button>
            </div>
          </fieldset>

          {save.isError && !Object.keys(errs).length && (
            <ErrorNotice title="Not saved" message={errorMessage(save.error)} />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending} disabled={!valid}>
              Save
            </Button>
          </div>
        </form>
      </Dialog>
      {newTrainer && (
        <TrainerDialog
          trainer={null}
          onClose={() => setNewTrainer(false)}
          onSaved={(t) => setPicks((all) => [...all, { trainer_id: t.id, role: all.length ? "co_trainer" : "lead" }])}
        />
      )}
    </>
  );
}
