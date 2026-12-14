"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { programsApi, reportsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { fileSafe } from "@/lib/export/download";
import { programWorkbook } from "@/lib/export/xlsx";
import { percent } from "@/lib/format";
import type { ProgramReport } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { Table, Td, Th, errorMessage } from "@/components/admin/common";
import { ExportBar, PrintButton, PrintHeader, ScoreBar, SectionTitle, Stat, useFileExport } from "./ReportChrome";

/** Program report: trainer feedback, quiz results across all quiz sessions, and the written answers. */
export function ProgramReportView({ programId }: { programId: string }) {
  const q = useQuery({ queryKey: qk.report("program", programId), queryFn: () => reportsApi.program(programId) });
  const sessions = useQuery({
    queryKey: qk.programSessions(programId),
    queryFn: () => programsApi.sessions(programId),
  });
  if (q.isError)
    return (
      <ErrorNotice title="Could not open the report" message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
    );
  if (!q.data)
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  return <Body report={q.data} sessions={sessions.data?.items ?? []} />;
}

function Body({
  report: r,
  sessions,
}: {
  report: ProgramReport;
  sessions: { id: string; title: string; status: string }[];
}) {
  const exporter = useFileExport();
  const f = r.feedback;
  const hasFeedback = f.statements.some((s) => s.count > 0);
  return (
    <div>
      <PrintHeader
        title={`${r.program.title}: program report`}
        subtitle={r.program.company?.name}
        client={r.program.show_client_logo ? r.program.company : null}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600">
          Trainer feedback, quiz results and written answers for the whole program.
        </p>
        <ExportBar>
          <Button
            loading={exporter.busy === "xlsx"}
            onClick={() =>
              exporter.run("xlsx", async () => ({
                blob: await programWorkbook(r),
                filename: `${fileSafe(r.program.title)}-program-report.xlsx`,
              }))
            }
          >
            Download Excel
          </Button>
          <PrintButton />
        </ExportBar>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Overall trainer score"
          value={f.overall_score === null ? "–" : `${f.overall_score.toFixed(2)} / 5`}
          hint="Average of the session ratings"
        />
        <Stat
          label="Net promoter score"
          value={f.nps === null ? "–" : f.nps}
          hint="% who would recommend (9–10) minus % who would not (0–6)"
        />
        <Stat
          label="Gave feedback"
          value={`${f.responded} of ${f.expected}`}
          hint={`${percent(f.response_rate)} response rate`}
          tone={f.response_rate !== null && f.response_rate >= 0.8 ? "green" : "neutral"}
        />
      </div>

      <SectionTitle note="Average rating for every statement, across the program's feedback sessions.">
        Trainer feedback
      </SectionTitle>
      <Card className="print:shadow-none">
        {!hasFeedback ? (
          <EmptyState title="No feedback yet" body="Ratings appear here once participants answer a feedback session." />
        ) : (
          <Table>
            <thead className="bg-ink-50">
              <tr>
                <Th>Statement</Th>
                <Th className="w-1/3">Average</Th>
                <Th className="text-right">Answers</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {f.statements.map((s) => (
                <tr key={s.label}>
                  <Td>{s.label}</Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <ScoreBar value={s.average === null ? null : s.average - s.min} max={s.max - s.min} />
                      </div>
                      <span className="w-12 text-right font-semibold tabular-nums">{s.average?.toFixed(2) ?? "–"}</span>
                    </div>
                  </Td>
                  <Td className="text-right tabular-nums">{s.count}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <SectionTitle note="Points are added up across all quiz sessions in this program.">Quiz results</SectionTitle>
      {r.quiz.sessions.length === 0 ? (
        <Card>
          <EmptyState title="No quiz in this program" body="Quiz results show here once a quiz session has run." />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="print:shadow-none">
            <CardHeader title="Participants" description={`${r.quiz.sessions.map((s) => s.title).join(", ")}`} />
            <Table>
              <thead className="bg-ink-50">
                <tr>
                  <Th>Rank</Th>
                  <Th>Name</Th>
                  <Th>Company</Th>
                  {r.quiz.sessions.map((s) => (
                    <Th key={s.session_id} className="text-right">
                      {s.title}
                    </Th>
                  ))}
                  <Th className="text-right">Total</Th>
                  <Th className="text-right">Accuracy</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {r.quiz.participants.map((p) => (
                  <tr key={p.participant.id}>
                    <Td className="font-semibold tabular-nums">{p.program_rank ?? "–"}</Td>
                    <Td className="font-medium">{p.participant.full_name}</Td>
                    <Td className="text-ink-600">{p.participant.company_name ?? "–"}</Td>
                    {r.quiz.sessions.map((s) => (
                      <Td key={s.session_id} className="text-right tabular-nums">
                        {p.by_session[s.session_id]?.points ?? "–"}
                      </Td>
                    ))}
                    <Td className="text-right font-semibold tabular-nums">{p.total_points}</Td>
                    <Td className="text-right tabular-nums">{percent(p.accuracy)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
          <Card className="print:shadow-none">
            <CardHeader title="Questions" description="How many people got each question right" />
            <Table>
              <thead className="bg-ink-50">
                <tr>
                  <Th>Question</Th>
                  <Th className="w-1/4">Got it right</Th>
                  <Th className="text-right">Answered</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {r.quiz.questions.map((qn) => (
                  <tr key={qn.slide_id}>
                    <Td>{qn.title}</Td>
                    <Td>
                      <div className="flex items-center gap-3">
                        <div className="flex-1">
                          <ScoreBar value={qn.accuracy === null ? null : qn.accuracy * 100} max={100} tone="navy" />
                        </div>
                        <span className="w-12 text-right tabular-nums">{percent(qn.accuracy)}</span>
                      </div>
                    </Td>
                    <Td className="text-right tabular-nums">{qn.answered}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}

      <SectionTitle note="Everything people wrote, grouped by question. Admins see the names; trainers never do.">
        Written answers
      </SectionTitle>
      {r.open_ended.every((q) => q.answers.length === 0) ? (
        <Card>
          <EmptyState title="No written answers yet" />
        </Card>
      ) : (
        <div className="space-y-3">
          {r.open_ended
            .filter((q) => q.answers.length > 0)
            .map((q) => (
              <Card key={q.slide_id} className="print:break-inside-avoid print:shadow-none">
                <details open={r.open_ended.length <= 2}>
                  <summary className="cursor-pointer px-5 py-3 font-semibold text-navy-900">
                    {q.question} <Badge>{q.answers.length}</Badge>
                  </summary>
                  <ul className="divide-y divide-ink-100 border-t border-ink-100">
                    {q.answers.map((a, i) => (
                      <li key={i} className="px-5 py-2.5 text-sm">
                        <p className="text-ink-900">{a.text}</p>
                        <p className="text-xs text-ink-500">{a.participant_name ?? "Anonymous"}</p>
                      </li>
                    ))}
                  </ul>
                </details>
              </Card>
            ))}
        </div>
      )}

      <SectionTitle note="Open a session's report to see every answer against each person.">
        Session reports
      </SectionTitle>
      {sessions.length === 0 ? (
        <p className="text-sm text-ink-500">No sessions yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2 print:hidden">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link
                href={`/admin/sessions/${s.id}/report`}
                className="inline-flex h-9 items-center rounded-lg bg-white px-3 text-sm font-medium text-navy-800 ring-1 ring-ink-300 hover:bg-ink-50"
              >
                {s.title} →
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
