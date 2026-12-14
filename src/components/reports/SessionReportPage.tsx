"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { reportsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { cn } from "@/lib/cn";
import { toCsv } from "@/lib/export/csv";
import { fileSafe } from "@/lib/export/download";
import { nonRespondersTable, sessionTable, slideTitle } from "@/lib/export/tables";
import { sessionWorkbook } from "@/lib/export/xlsx";
import { isInteractiveType, isQuizType, type SessionReport } from "@/lib/schemas";
import { formatDateTime, percent } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { SlideView } from "@/components/slides/SlideView";
import { SearchInput, errorMessage, useCopy } from "@/components/admin/common";
import { ExportBar, PrintButton, PrintHeader, SectionTitle, Stat, useFileExport } from "./ReportChrome";

type Filter = "all" | "answered" | "not" | "walkin" | "code";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Everyone" },
  { key: "answered", label: "Answered" },
  { key: "not", label: "Not answered" },
  { key: "walkin", label: "Walk-ins" },
  { key: "code", label: "Used join code" },
];
const SHOW_FIRST = 100;

export function SessionReportPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: qk.report("session", id), queryFn: () => reportsApi.session(id) });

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
      <div className="space-y-4">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  return <Body report={q.data} />;
}

function Body({ report: r }: { report: SessionReport }) {
  const exporter = useFileExport();
  const table = useMemo(() => sessionTable(r), [r]);
  const base = fileSafe(`${r.session.title}-report`);
  const t = r.totals;
  const quizSession = r.leaderboard !== null;

  return (
    <>
      <PrintHeader
        title={`${r.session.title}: session report`}
        subtitle={r.program.company ? `${r.program.title} · ${r.program.company.name}` : r.program.title}
        client={r.program.show_client_logo ? r.program.company : null}
      />
      <Link
        href={`/admin/programs/${r.program.id}?tab=sessions`}
        className="text-sm text-brand-600 hover:underline print:hidden"
      >
        ← {r.program.title}
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-navy-900">{r.session.title}</h1>
            <Badge tone={r.session.status === "live" ? "green" : "neutral"}>{r.session.status}</Badge>
            <Badge tone="navy">{r.session.pace_mode === "presenter" ? "Presenter-paced" : "Self-paced"}</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-600">
            {r.program.company ? `${r.program.company.name} · ` : ""}
            {r.program.title} · report made {formatDateTime(r.generated_at)}
          </p>
        </div>
        <ExportBar>
          <Button
            loading={exporter.busy === "xlsx"}
            onClick={() =>
              exporter.run("xlsx", async () => ({ blob: await sessionWorkbook(r), filename: `${base}.xlsx` }))
            }
          >
            Download Excel
          </Button>
          <Button
            variant="secondary"
            loading={exporter.busy === "csv"}
            onClick={() =>
              exporter.run("csv", async () => ({
                blob: new Blob([toCsv(table)], { type: "text/csv;charset=utf-8" }),
                filename: `${base}.csv`,
              }))
            }
          >
            Download CSV
          </Button>
          <PrintButton />
        </ExportBar>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Enrolled" value={t.expected} />
        <Stat label="Joined" value={t.joined} />
        <Stat
          label="Answered"
          value={t.responded}
          hint={`${percent(t.response_rate)} response rate`}
          tone={t.response_rate !== null && t.response_rate >= 0.8 ? "green" : "neutral"}
        />
        {r.session.pace_mode === "audience" ? (
          <Stat label="Finished" value={t.completed} hint="pressed Submit feedback" />
        ) : (
          <Stat label="Not answered" value={r.non_responders.length} />
        )}
        <Stat
          label="Walk-ins"
          value={t.walkins}
          tone={t.walkins ? "amber" : "neutral"}
          hint="not on the registered list"
        />
        <Stat
          label="Used join code"
          value={t.join_code_entries}
          tone={t.join_code_entries ? "amber" : "neutral"}
          hint="check for misuse"
        />
      </div>

      <SectionTitle note="Combined results. Names never show here.">Results by question</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-1">
        {r.slides.map((entry, i) =>
          entry.results && (isInteractiveType(entry.slide.type) || entry.slide.type === "leaderboard") ? (
            <Card key={entry.slide.id} className="overflow-hidden print:break-inside-avoid print:shadow-none">
              <p className="border-b border-ink-100 px-4 py-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                {slideTitle(entry, i)} · {entry.results.total_responses} answer
                {entry.results.total_responses === 1 ? "" : "s"}
              </p>
              <SlideView
                slide={entry.slide}
                theme="light"
                results={entry.results}
                quiz={isQuizType(entry.slide.type) ? { status: "ended", endsAt: null } : undefined}
                label={entry.slide.title}
              />
            </Card>
          ) : null,
        )}
      </div>

      <SectionTitle note="Every answer is against the person who gave it. Search, filter and sort the table, or download it.">
        Who answered what
      </SectionTitle>
      <PeopleTable report={r} table={table} quizSession={quizSession} />

      <NonResponders report={r} />
    </>
  );
}

function PeopleTable({
  report: r,
  table,
  quizSession,
}: {
  report: SessionReport;
  table: ReturnType<typeof sessionTable>;
  quizSession: boolean;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const [all, setAll] = useState(false);

  const items = useMemo(() => {
    const needle = search.trim().toLowerCase();
    let list = r.rows.map((row, i) => ({ row, cells: table.rows[i]! }));
    list = list.filter(({ row }) => {
      const p = row.participant;
      if (filter === "answered" && !row.answers.length) return false;
      if (filter === "not" && row.answers.length) return false;
      if (filter === "walkin" && p.source !== "walk_in") return false;
      if (filter === "code" && !row.join_code_used) return false;
      if (!needle) return true;
      return [
        p.full_name,
        p.mobile,
        p.company_name,
        p.department,
        p.employee_code,
        p.registration_id,
        p.designation,
      ].some((v) => v?.toLowerCase().includes(needle));
    });
    if (sort)
      list = [...list].sort((a, b) => {
        const x = a.cells[sort.col];
        const y = b.cells[sort.col];
        const cmp =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true, sensitivity: "base" });
        return cmp * sort.dir;
      });
    return list;
  }, [r.rows, table.rows, search, filter, sort]);

  const shown = all ? items : items.slice(0, SHOW_FIRST);
  return (
    <Card className="print:shadow-none">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4 print:hidden">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search name, mobile, company, employee code"
          label="Search people"
          className="w-full max-w-sm"
        />
        <div role="group" aria-label="Filter people" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-full px-3 py-1 text-sm font-medium focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none",
                filter === f.key ? "bg-navy-900 text-white" : "bg-ink-100 text-ink-700 hover:bg-ink-200",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="ml-auto text-sm text-ink-500" role="status">
          {items.length} of {r.rows.length} people
        </p>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Nobody matches" body="Change the search or the filter to see more people." />
      ) : (
        <div className="max-h-[70vh] overflow-auto print:max-h-none">
          <table className="w-max min-w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-ink-50">
              <tr>
                {table.header.map((h, i) => (
                  <th
                    key={`${h}-${i}`}
                    scope="col"
                    aria-sort={sort?.col === i ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
                    className={cn(
                      "px-3 py-2.5 text-xs font-semibold tracking-wide whitespace-nowrap text-ink-500 uppercase",
                      i === 0 && "sticky left-0 z-20 bg-ink-50",
                    )}
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 uppercase hover:text-ink-900"
                      onClick={() =>
                        setSort((s) => (s?.col === i ? (s.dir === 1 ? { col: i, dir: -1 } : null) : { col: i, dir: 1 }))
                      }
                    >
                      {h}
                      <span aria-hidden className="text-ink-400">
                        {sort?.col === i ? (sort.dir === 1 ? "▲" : "▼") : ""}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {shown.map(({ row, cells }) => (
                <tr key={row.participant.id} className="hover:bg-ink-50/60">
                  {cells.map((c, i) => (
                    <td
                      key={i}
                      className={cn(
                        "px-3 py-2 align-top",
                        i === 0 && "sticky left-0 z-[1] bg-white font-medium whitespace-nowrap",
                        i >= 12 && "min-w-48",
                      )}
                    >
                      {i === 0 ? (
                        <span className="flex items-center gap-2">
                          {String(c)}
                          {row.participant.source === "walk_in" && <Badge tone="amber">Walk-in</Badge>}
                          {row.join_code_used && <Badge tone="amber">Join code</Badge>}
                        </span>
                      ) : c === null || c === "" ? (
                        <span className="text-ink-300">–</span>
                      ) : (
                        String(c)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!all && items.length > SHOW_FIRST && (
        <div className="border-t border-ink-100 p-3 text-center print:hidden">
          <Button variant="ghost" onClick={() => setAll(true)}>
            Show all {items.length} people
          </Button>
        </div>
      )}
      {quizSession && (
        <p className="border-t border-ink-100 px-4 py-2 text-xs text-ink-500">
          Points use the server clock and the formula in BACKEND-RULES.md.
        </p>
      )}
    </Card>
  );
}

function NonResponders({ report: r }: { report: SessionReport }) {
  const { copy } = useCopy();
  const t = nonRespondersTable(r);
  return (
    <>
      <SectionTitle note="Enrolled people with no answer on any question.">
        Not answered ({r.non_responders.length})
      </SectionTitle>
      <Card className="print:shadow-none">
        {r.non_responders.length === 0 ? (
          <CardHeader title="Everyone enrolled has answered" />
        ) : (
          <>
            <CardHeader
              title={`${r.non_responders.length} people`}
              actions={
                <Button
                  size="sm"
                  variant="secondary"
                  className="print:hidden"
                  onClick={() => void copy(r.non_responders.map((p) => p.mobile).join("\n"), "Mobile numbers copied")}
                >
                  Copy mobile numbers
                </Button>
              }
            />
            <ul className="grid gap-x-6 gap-y-1 p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {t.rows.map((row, i) => (
                <li key={i} className="flex justify-between gap-3 border-b border-ink-100 py-1.5">
                  <span className="font-medium text-ink-900">{String(row[0])}</span>
                  <span className="text-ink-500 tabular-nums">
                    {String(row[1])}
                    {r.non_responders[i]?.company_name ? ` · ${r.non_responders[i]!.company_name}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
