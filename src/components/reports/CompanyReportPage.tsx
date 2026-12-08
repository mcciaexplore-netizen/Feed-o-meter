"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { reportsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { fileSafe } from "@/lib/export/download";
import { companyWorkbook } from "@/lib/export/xlsx";
import { formatDateRange, percent } from "@/lib/format";
import type { CompanyReport } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { Toggle } from "@/components/ui/Field";
import { Table, Td, Th, errorMessage } from "@/components/admin/common";
import { ExportBar, PrintButton, PrintHeader, Stat, useFileExport } from "./ReportChrome";

/** Summary for the client company. Participant names are off unless you switch them on. */
export function CompanyReportPage() {
  const { id } = useParams<{ id: string }>();
  const [names, setNames] = useState(false);
  const q = useQuery({
    queryKey: qk.report("company", id, names ? "names" : ""),
    queryFn: () => reportsApi.company(id, names),
    placeholderData: (prev) => prev,
  });
  if (q.isError)
    return (
      <ErrorNotice
        title="Could not open this report"
        message={errorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  if (!q.data)
    return (
      <div className="space-y-3">
        <Skeleton className="h-9 w-1/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  return <Body report={q.data} names={names} onNames={setNames} />;
}

function Body({ report: r, names, onNames }: { report: CompanyReport; names: boolean; onNames(v: boolean): void }) {
  const exporter = useFileExport();
  const people = r.programs.reduce((n, p) => n + p.participant_count, 0);
  const attended = r.programs.reduce((n, p) => n + p.attendance, 0);
  return (
    <>
      <PrintHeader
        title={`${r.company.name}: training summary`}
        subtitle="MCCIA Capacity Building Programs"
        client={r.company}
      />
      <Link href="/admin/companies" className="text-sm text-brand-600 hover:underline print:hidden">
        ← Companies
      </Link>
      <div className="mt-2 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">{r.company.name}</h1>
          <p className="mt-1 text-sm text-ink-600">Summary of every program MCCIA ran for this company.</p>
        </div>
        <ExportBar>
          <div className="w-72 rounded-lg bg-white p-3 ring-1 ring-ink-200">
            <Toggle
              label="Include participant names"
              hint="Share with the client only if they asked for it"
              checked={names}
              onChange={onNames}
            />
          </div>
          <Button
            loading={exporter.busy === "xlsx"}
            onClick={() =>
              exporter.run("xlsx", async () => ({
                blob: await companyWorkbook(r),
                filename: `${fileSafe(r.company.name)}-summary.xlsx`,
              }))
            }
          >
            Download Excel
          </Button>
          <PrintButton />
        </ExportBar>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Programs" value={r.programs.length} />
        <Stat label="Participants" value={people} />
        <Stat label="Attended at least one session" value={`${attended} of ${people}`} />
      </div>

      {r.programs.length === 0 ? (
        <Card className="mt-6">
          <EmptyState title="No programs for this company yet" />
        </Card>
      ) : (
        r.programs.map((p) => (
          <Card key={p.program_id} className="mt-6 print:break-inside-avoid print:shadow-none">
            <CardHeader
              title={p.title}
              description={`${formatDateRange(p.start_date, p.end_date)} · ${p.trainers.join(", ") || "no trainer listed"}`}
              actions={<Badge tone="navy">{p.participant_count} participants</Badge>}
            />
            <div className="grid gap-3 p-5 sm:grid-cols-3">
              <Stat label="Attended" value={`${p.attendance} of ${p.participant_count}`} />
              <Stat
                label="Trainer score"
                value={p.overall_score === null ? "–" : `${p.overall_score.toFixed(2)} / 5`}
                tone={p.overall_score !== null && p.overall_score >= 4 ? "green" : "neutral"}
              />
              <Stat label="Quiz accuracy" value={percent(p.average_quiz_accuracy)} hint="correct answers in the quiz" />
            </div>
            {r.include_names && p.participants && (
              <Table className="border-t border-ink-100">
                <thead className="bg-ink-50">
                  <tr>
                    <Th>Name</Th>
                    <Th>Employee code</Th>
                    <Th>Department</Th>
                    <Th className="text-right">Quiz points</Th>
                    <Th>Feedback</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {p.participants.map((x, i) => (
                    <tr key={i}>
                      <Td className="font-medium">{x.full_name}</Td>
                      <Td className="text-ink-600">{x.employee_code ?? "–"}</Td>
                      <Td className="text-ink-600">{x.department ?? "–"}</Td>
                      <Td className="text-right tabular-nums">{x.quiz_points ?? "–"}</Td>
                      <Td>{x.feedback_submitted ? <Badge tone="green">Given</Badge> : <Badge>Not given</Badge>}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        ))
      )}
    </>
  );
}
