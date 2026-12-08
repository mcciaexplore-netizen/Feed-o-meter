"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { programsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { downloadBlob } from "@/lib/export/download";
import {
  checkRows,
  readTable,
  templateCsv,
  toSyncItems,
  type Checked,
  type RowStatus,
} from "@/lib/import/participants";
import type { Program } from "@/lib/schemas";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { errorMessage } from "./common";

const SHOW = 200;
const STATUS: Record<RowStatus, { label: string; tone: "green" | "navy" | "neutral" | "danger" }> = {
  new: { label: "Will be added", tone: "green" },
  update: { label: "Will be updated", tone: "navy" },
  skip: { label: "Skipped", tone: "neutral" },
  error: { label: "Problem", tone: "danger" },
};

interface Done {
  created: number;
  updated: number;
  unchanged: number;
  errors: { index: number; message: string }[];
}

/**
 * Import a list from Excel or CSV: choose the file, see exactly what will happen to every row, then confirm.
 * Nothing is saved until "Import". The file is read in the browser and never uploaded as a file.
 */
export function ImportParticipantsDialog({
  program,
  existing,
  onClose,
}: {
  program: Program;
  existing: { name: string; mobile: string }[];
  onClose(): void;
}) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const items = checked ? toSyncItems(checked.rows) : [];
  const run = useMutation({
    mutationFn: () => programsApi.syncParticipants(program.id, { participants: items, remove_missing: false }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: qk.programParticipants(program.id) });
      void qc.invalidateQueries({ queryKey: qk.program(program.id) });
      setDone(res);
    },
    onError: (e) => setReadError(errorMessage(e)),
  });

  async function choose(file: File | undefined) {
    if (!file) return;
    setReadError(null);
    setChecked(null);
    setFileName(file.name);
    try {
      setChecked(checkRows(await readTable(file), existing));
    } catch (e) {
      setReadError(e instanceof Error ? e.message : "That file could not be read.");
    }
  }

  const c = checked?.counts;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Import participants"
      description="Choose an Excel or CSV file with a Name column and a Mobile column. You will see what happens to every row before anything is saved."
      className="max-w-3xl"
    >
      {done ? (
        <div className="space-y-4">
          <p role="status" className="rounded-xl bg-green-50 p-4 text-green-900 ring-1 ring-green-200">
            Done: <strong>{done.created}</strong> added, <strong>{done.updated}</strong> updated,{" "}
            <strong>{done.unchanged}</strong> unchanged.
          </p>
          {done.errors.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-danger-700">
              {done.errors.map((e) => (
                <li key={e.index}>
                  Row {e.index + 2}: {e.message}
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end">
            <Button onClick={onClose}>Close</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={input}
              type="file"
              accept=".xlsx,.csv,.txt"
              className="sr-only"
              aria-label="Choose a file"
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button variant={checked ? "secondary" : "primary"} onClick={() => input.current?.click()}>
              {checked ? "Choose another file" : "Choose file"}
            </Button>
            {fileName && <span className="text-sm text-ink-600">{fileName}</span>}
            <button
              type="button"
              className="ml-auto text-sm text-brand-600 underline"
              onClick={() =>
                downloadBlob(new Blob([templateCsv()], { type: "text/csv;charset=utf-8" }), "participants-template.csv")
              }
            >
              Download a sample file
            </button>
          </div>

          {readError && (
            <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
              {readError}
            </p>
          )}
          {checked?.fileProblem && (
            <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
              {checked.fileProblem}
            </p>
          )}

          {checked && !checked.fileProblem && c && (
            <>
              <div className="flex flex-wrap gap-2 text-sm" role="status">
                <Badge tone="green">{c.new} to add</Badge>
                <Badge tone="navy">{c.update} to update</Badge>
                {c.skip > 0 && <Badge>{c.skip} skipped</Badge>}
                {c.error > 0 && <Badge tone="danger">{c.error} with problems (not imported)</Badge>}
              </div>
              <div className="max-h-80 overflow-auto rounded-lg ring-1 ring-ink-200">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-ink-50 text-xs text-ink-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Mobile</th>
                      <th className="px-3 py-2">What happens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {checked.rows.slice(0, SHOW).map((r) => (
                      <tr key={r.line} className={cn(r.status === "error" && "bg-danger-50/60")}>
                        <td className="px-3 py-2 text-ink-500 tabular-nums">{r.line}</td>
                        <td className="px-3 py-2 font-medium">{r.name || "–"}</td>
                        <td className="px-3 py-2 tabular-nums">{r.mobile ?? r.rawMobile}</td>
                        <td className="px-3 py-2">
                          <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                          {r.note && <span className="mt-1 block text-xs text-ink-600">{r.note}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {checked.rows.length > SHOW && (
                  <p className="p-3 text-center text-xs text-ink-500">
                    Showing the first {SHOW} of {checked.rows.length} rows. All of them are imported.
                  </p>
                )}
              </div>
            </>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={items.length === 0} loading={run.isPending} onClick={() => run.mutate()}>
              {items.length ? `Import ${items.length} ${items.length === 1 ? "person" : "people"}` : "Import"}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
