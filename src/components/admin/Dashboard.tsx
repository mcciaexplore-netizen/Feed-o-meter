"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { DashboardStats, Program } from "@/lib/schemas";
import { formatDateRange, percent, rating } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { PageHeader } from "./AdminShell";
import { isApiError } from "@/lib/api/errors";

export function Dashboard() {
  const q = useQuery({ queryKey: qk.dashboard, queryFn: dashboardApi.get });

  return (
    <>
      <PageHeader title="Dashboard" description="Live and upcoming sessions, and how programs are going." />
      {q.isError ? (
        <ErrorNotice
          message={isApiError(q.error) ? q.error.userMessage : "Could not load the dashboard."}
          onRetry={() => void q.refetch()}
        />
      ) : (
        <div className="space-y-6">
          <Stats data={q.data} />
          <div className="grid gap-6 lg:grid-cols-2">
            <SessionList
              title="Live now"
              empty="No session is live right now."
              items={q.data?.live_sessions}
              loading={q.isPending}
              live
            />
            <SessionList
              title="Upcoming sessions"
              empty="No sessions are prepared yet."
              items={q.data?.upcoming_sessions}
              loading={q.isPending}
            />
          </div>
          <RecentPrograms programs={q.data?.recent_programs} loading={q.isPending} />
        </div>
      )}
    </>
  );
}

function Stats({ data }: { data?: DashboardStats }) {
  const items = [
    { label: "Programs this month", value: data ? String(data.programs_this_month) : null },
    { label: "Average trainer rating", value: data ? rating(data.average_trainer_rating) : null },
    { label: "Response rate (90 days)", value: data ? percent(data.response_rate) : null },
  ];
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {items.map((s) => (
        <Card key={s.label} className="p-5">
          <dt className="text-sm text-ink-500">{s.label}</dt>
          <dd className="mt-1 font-heading text-3xl font-bold text-navy-900">
            {s.value ?? <Skeleton className="h-9 w-24" />}
          </dd>
        </Card>
      ))}
    </dl>
  );
}

function SessionList({
  title,
  empty,
  items,
  loading,
  live,
}: {
  title: string;
  empty: string;
  items?: DashboardStats["live_sessions"];
  loading: boolean;
  live?: boolean;
}) {
  return (
    <Card>
      <CardHeader title={title} />
      {loading ? (
        <div className="space-y-3 p-5">
          <Skeleton className="w-2/3" />
          <Skeleton className="w-1/2" />
        </div>
      ) : !items?.length ? (
        <EmptyState title={empty} />
      ) : (
        <ul className="divide-y divide-ink-100">
          {items.map(({ session, program_title, company_name }) => (
            <li key={session.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-navy-900">
                  {live && session.pace_mode === "presenter" ? (
                    <Link href={`/present/${session.id}/presenter`} className="hover:underline">
                      {session.title}
                    </Link>
                  ) : (
                    session.title
                  )}
                </p>
                <p className="truncate text-sm text-ink-500">
                  {program_title} · {company_name}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge tone="neutral">{session.pace_mode === "presenter" ? "Presenter-paced" : "Self-paced"}</Badge>
                {live ? (
                  <Badge tone="green">● Live</Badge>
                ) : (
                  <code className="text-sm text-ink-600" aria-label={`Join code ${session.join_code}`}>
                    {session.join_code}
                  </code>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const STATUS_LABEL = {
  draft: "Draft",
  scheduled: "Scheduled",
  ongoing: "Ongoing",
  completed: "Completed",
  cancelled: "Cancelled",
} as const;
const STATUS_TONE = {
  draft: "neutral",
  scheduled: "navy",
  ongoing: "green",
  completed: "neutral",
  cancelled: "danger",
} as const;

function RecentPrograms({ programs, loading }: { programs?: Program[]; loading: boolean }) {
  return (
    <Card>
      <CardHeader title="Recent programs" />
      {loading ? (
        <div className="space-y-3 p-5">
          <Skeleton className="w-3/4" />
          <Skeleton className="w-2/3" />
        </div>
      ) : !programs?.length ? (
        <EmptyState title="No programs yet" body="Programs you create will appear here." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-ink-500">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium">
                  Program
                </th>
                <th scope="col" className="px-5 py-2 font-medium">
                  Company
                </th>
                <th scope="col" className="px-5 py-2 font-medium">
                  Dates
                </th>
                <th scope="col" className="px-5 py-2 font-medium">
                  Trainer
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium">
                  Participants
                </th>
                <th scope="col" className="px-5 py-2 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {programs.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3 font-medium text-navy-900">
                    <Link href={`/admin/programs/${p.id}`} className="hover:underline">
                      {p.title}
                    </Link>
                  </td>
                  <td className="px-5 py-3">{p.company.name}</td>
                  <td className="px-5 py-3 whitespace-nowrap">{formatDateRange(p.start_date, p.end_date)}</td>
                  <td className="px-5 py-3">{p.trainers.map((t) => t.name).join(", ") || "–"}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{p.participant_count}</td>
                  <td className="px-5 py-3">
                    <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
