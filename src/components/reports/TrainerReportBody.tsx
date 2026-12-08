import { formatDateRange, percent } from "@/lib/format";
import type { TrainerReport } from "@/lib/schemas";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/Card";
import { Table, Td, Th } from "@/components/admin/common";
import { ScoreBar, SectionTitle, Stat } from "./ReportChrome";

/**
 * The trainer's scores: combined only, never participant names. Shown to admins and, through the read-only
 * link, to the trainer. The two views use this same component so they can never differ.
 */
export function TrainerReportBody({ report: r }: { report: TrainerReport }) {
  const scored = r.programs.filter((p) => p.overall_score !== null);
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Overall average"
          value={r.overall_average === null ? "–" : `${r.overall_average.toFixed(2)} / 5`}
          hint="All session ratings across programs"
          tone={r.overall_average !== null && r.overall_average >= 4 ? "green" : "neutral"}
        />
        <Stat label="Programs" value={r.programs.length} hint={`${scored.length} with ratings`} />
        <Stat
          label="Best program score"
          value={scored.length ? Math.max(...scored.map((p) => p.overall_score!)).toFixed(2) : "–"}
        />
      </div>

      <SectionTitle note="Score for each program, oldest first.">Scores over time</SectionTitle>
      <Card className="p-5 print:shadow-none">
        {r.programs.length === 0 ? (
          <EmptyState title="No programs yet" />
        ) : (
          <ul className="space-y-4">
            {r.programs.map((p) => (
              <li key={p.program_id}>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium text-navy-900">
                    {p.title} <span className="font-normal text-ink-500">· {p.company_name}</span>
                  </p>
                  <p className="text-sm text-ink-600">
                    {formatDateRange(p.start_date, p.end_date)} ·{" "}
                    <span className="font-semibold text-navy-900 tabular-nums">
                      {p.overall_score === null ? "no ratings yet" : `${p.overall_score.toFixed(2)} / 5`}
                    </span>
                  </p>
                </div>
                <ScoreBar value={p.overall_score === null ? null : p.overall_score - 1} max={4} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {r.programs.map((p) => (
        <Card key={p.program_id} className="mt-4 print:break-inside-avoid print:shadow-none">
          <CardHeader
            title={p.title}
            description={`${p.company_name} · ${formatDateRange(p.start_date, p.end_date)}`}
            actions={
              <>
                <Badge tone={p.role === "lead" ? "green" : "neutral"}>
                  {p.role === "lead" ? "Lead trainer" : "Co-trainer"}
                </Badge>
                <Badge>{percent(p.response_rate)} responded</Badge>
              </>
            }
          />
          {p.statements.length === 0 ? (
            <p className="p-5 text-sm text-ink-500">No ratings yet.</p>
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
                {p.statements.map((s) => (
                  <tr key={s.label}>
                    <Td>{s.label}</Td>
                    <Td>
                      <div className="flex items-center gap-3">
                        <div className="flex-1">
                          <ScoreBar value={s.average === null ? null : s.average - s.min} max={s.max - s.min} />
                        </div>
                        <span className="w-12 text-right font-semibold tabular-nums">
                          {s.average?.toFixed(2) ?? "–"}
                        </span>
                      </div>
                    </Td>
                    <Td className="text-right tabular-nums">{s.count}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      ))}
    </div>
  );
}
