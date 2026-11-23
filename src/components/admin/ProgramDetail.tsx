"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { programsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { Program } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatDate, formatDateRange } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { ProgramDialog } from "./ProgramDialog";
import { ParticipantsTab } from "./ParticipantsTab";
import { SessionsTab } from "./SessionsTab";
import { ProgramStatusBadge } from "./programUi";
import { DetailRow, errorMessage } from "./common";

type TabKey = "overview" | "participants" | "sessions" | "report";
const TAB_KEYS: TabKey[] = ["overview", "participants", "sessions", "report"];

export function ProgramDetail() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const tabParam = search.get("tab") as TabKey | null;
  const tab: TabKey = tabParam && TAB_KEYS.includes(tabParam) ? tabParam : "overview";
  const [editing, setEditing] = useState(false);
  const program = useQuery({ queryKey: qk.program(id), queryFn: () => programsApi.get(id) });
  const participants = useQuery({ queryKey: qk.programParticipants(id), queryFn: () => programsApi.participants(id) });
  const needsReview = participants.data?.items.filter((p) => p.needs_review).length ?? 0;

  if (program.isError)
    return (
      <div className="space-y-4">
        <Link href="/admin/programs" className="text-sm text-green-700 hover:underline">
          ← Programs
        </Link>
        <ErrorNotice
          title="Could not open this program"
          message={errorMessage(program.error)}
          onRetry={() => void program.refetch()}
        />
      </div>
    );
  if (!program.data)
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="w-1/3" />
      </div>
    );
  const p = program.data;

  return (
    <>
      <Link href="/admin/programs" className="text-sm text-green-700 hover:underline">
        ← Programs
      </Link>
      <div className="mt-2 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-navy-900">{p.title}</h1>
            <ProgramStatusBadge status={p.status} />
          </div>
          <p className="mt-1 text-sm text-ink-600">
            {p.company.name} · {formatDateRange(p.start_date, p.end_date)}
            {p.trainers.length > 0 && <> · {p.trainers.map((t) => t.name).join(", ")}</>}
          </p>
        </div>
        {can("super_admin", "admin") && (
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit program
          </Button>
        )}
      </div>

      <Tabs<TabKey>
        label="Program sections"
        active={tab}
        onChange={(k) => router.replace(k === "overview" ? pathname : `${pathname}?tab=${k}`, { scroll: false })}
        tabs={[
          { key: "overview", label: "Overview" },
          {
            key: "participants",
            label: "Participants",
            badge: needsReview ? (
              <Badge tone="amber">{needsReview} to review</Badge>
            ) : (
              <Badge>{p.participant_count}</Badge>
            ),
          },
          { key: "sessions", label: "Sessions", badge: <Badge>{p.session_count}</Badge> },
          { key: "report", label: "Report" },
        ]}
      >
        {tab === "overview" && (
          <Overview
            program={p}
            needsReview={needsReview}
            onGoParticipants={() => router.replace(`${pathname}?tab=participants`)}
          />
        )}
        {tab === "participants" && <ParticipantsTab program={p} />}
        {tab === "sessions" && <SessionsTab program={p} />}
        {tab === "report" && (
          <Card>
            <EmptyState
              title="Reports arrive in Phase 5"
              body="The program report will show trainer feedback, quiz results across all quiz sessions, and open-ended answers."
            />
          </Card>
        )}
      </Tabs>
      {editing && <ProgramDialog program={p} onClose={() => setEditing(false)} />}
    </>
  );
}

function Overview({
  program: p,
  needsReview,
  onGoParticipants,
}: {
  program: Program;
  needsReview: number;
  onGoParticipants(): void;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <Card>
        <CardHeader title="Details" />
        <dl className="divide-y divide-ink-100 px-5 py-2">
          <DetailRow label="Company">{p.company.name}</DetailRow>
          <DetailRow label="Dates">
            {formatDate(p.start_date)} to {formatDate(p.end_date)}
          </DetailRow>
          <DetailRow label="Venue">{p.venue ?? "–"}</DetailRow>
          <DetailRow label="Delivery">{p.delivery_mode === "online" ? "Online" : "In person"}</DetailRow>
          <DetailRow label="Trainers">
            {p.trainers.length
              ? p.trainers.map((t) => `${t.name} (${t.role === "lead" ? "lead" : "co-trainer"})`).join(", ")
              : "–"}
          </DetailRow>
          <DetailRow label="Portal program ID">{p.external_program_id ?? "–"}</DetailRow>
          <DetailRow label="Client logo">{p.show_client_logo ? "Shown next to the MCCIA logo" : "Not shown"}</DetailRow>
        </dl>
      </Card>
      <div className="space-y-4">
        <Card className="p-5">
          <p className="text-sm text-ink-500">Participants</p>
          <p className="font-heading text-3xl font-bold text-navy-900">{p.participant_count}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-ink-500">Sessions</p>
          <p className="font-heading text-3xl font-bold text-navy-900">{p.session_count}</p>
        </Card>
        {needsReview > 0 && (
          <div role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <p className="font-semibold">
              {needsReview} walk-in{needsReview > 1 ? "s" : ""} to review
            </p>
            <p className="mt-1">
              Someone joined with a mobile number shared by several participants. Link them to the right person.
            </p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={onGoParticipants}>
              Review now
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
