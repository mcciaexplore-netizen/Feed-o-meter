"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { reportsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { fileSafe } from "@/lib/export/download";
import { trainerWorkbook } from "@/lib/export/xlsx";
import { formatDate } from "@/lib/format";
import type { TrainerReport } from "@/lib/schemas";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { errorMessage, useCopy } from "@/components/admin/common";
import { ExportBar, PrintButton, PrintHeader, useFileExport } from "./ReportChrome";
import { TrainerReportBody } from "./TrainerReportBody";

/** A trainer's scores across programs (admins), with a button that makes the trainer's read-only link. */
export function TrainerReportPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: qk.report("trainer", id), queryFn: () => reportsApi.trainer(id) });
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
        <Skeleton className="h-28 w-full" />
      </div>
    );
  return <Body report={q.data} trainerId={id} />;
}

function Body({ report: r, trainerId }: { report: TrainerReport; trainerId: string }) {
  const exporter = useFileExport();
  return (
    <>
      <PrintHeader title={`${r.trainer.name}: trainer report`} subtitle={r.trainer.organisation ?? undefined} />
      <Link href="/admin/trainers" className="text-sm text-brand-600 hover:underline print:hidden">
        ← Trainers
      </Link>
      <div className="mt-2 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">{r.trainer.name}</h1>
          <p className="mt-1 text-sm text-ink-600">
            {r.trainer.organisation ? `${r.trainer.organisation} · ` : ""}Combined scores only. Participant names are
            never shown here.
          </p>
        </div>
        <ExportBar>
          <Button
            loading={exporter.busy === "xlsx"}
            onClick={() =>
              exporter.run("xlsx", async () => ({
                blob: await trainerWorkbook(r),
                filename: `${fileSafe(r.trainer.name)}-trainer-report.xlsx`,
              }))
            }
          >
            Download Excel
          </Button>
          <PrintButton />
        </ExportBar>
      </div>
      <TrainerReportBody report={r} />
      <ShareLink trainerId={trainerId} name={r.trainer.name} />
    </>
  );
}

function ShareLink({ trainerId, name }: { trainerId: string; name: string }) {
  const toast = useToast();
  const { copy } = useCopy();
  const [link, setLink] = useState<{ url: string; expires: string } | null>(null);
  const make = useMutation({
    mutationFn: () => reportsApi.trainerViewLink(trainerId),
    onSuccess: (res) => setLink({ url: res.link_url, expires: res.token_expires_at }),
    onError: (e) => toast(errorMessage(e), "error"),
  });
  return (
    <Card className="mt-8 print:hidden">
      <CardHeader
        title={`Read-only link for ${name}`}
        description="The trainer opens it to see this page. It is not a login, and it shows combined scores only. Making a new link switches off the old one."
        actions={
          <Button variant={link ? "secondary" : "primary"} loading={make.isPending} onClick={() => make.mutate()}>
            {link ? "Make a new link" : "Create link"}
          </Button>
        }
      />
      {link && (
        <div className="space-y-2 p-5">
          <div className="flex flex-wrap gap-2">
            <input
              readOnly
              aria-label={`Read-only link for ${name}`}
              value={link.url}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-lg bg-ink-50 px-3 text-sm ring-1 ring-ink-300 ring-inset"
            />
            <Button variant="secondary" onClick={() => void copy(link.url, "Link copied")}>
              Copy link
            </Button>
          </div>
          <p className="text-sm text-ink-500">Works until {formatDate(link.expires)}.</p>
        </div>
      )}
    </Card>
  );
}
