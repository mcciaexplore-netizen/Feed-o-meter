"use client";

/**
 * What a trainer sees when they open their read-only link (/t/{token}). No login, no admin screens, and only
 * combined scores: never participant names. The token goes to the API in the X-Trainer-Token header.
 */
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { reportsApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { qk } from "@/lib/api/keys";
import { Logo } from "@/components/brand/Logo";
import { Skeleton } from "@/components/ui/Card";
import { PrintButton, PrintHeader } from "./ReportChrome";
import { TrainerReportBody } from "./TrainerReportBody";

export function TrainerViewPage() {
  const { token } = useParams<{ token: string }>();
  const q = useQuery({
    queryKey: qk.trainerView(token),
    queryFn: ({ signal }) => reportsApi.trainerView(token, signal),
    retry: false,
  });
  const bad = isApiError(q.error) && q.error.code.startsWith("TOKEN_");

  return (
    <div className="min-h-dvh bg-ink-50">
      <header className="flex items-center justify-between border-b border-ink-200 bg-white px-4 py-3 md:px-8 print:hidden">
        <Logo />
        <PrintButton />
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 md:px-8">
        {q.data ? (
          <>
            <PrintHeader
              title={`${q.data.trainer.name}: feedback scores`}
              subtitle={q.data.trainer.organisation ?? undefined}
            />
            <h1 className="text-2xl font-bold text-navy-900">Your feedback scores</h1>
            <p className="mt-1 mb-6 text-sm text-ink-600">
              {q.data.trainer.name} · combined scores from participants. Names are never shown.
            </p>
            <TrainerReportBody report={q.data} />
          </>
        ) : q.isError ? (
          <div
            role="alert"
            className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-8 text-center shadow-(--shadow-card)"
          >
            <h1 className="text-xl font-bold text-navy-900">
              {bad ? "This link is no longer active" : "We could not open your scores"}
            </h1>
            <p className="mt-2 text-ink-600">
              {bad
                ? "It may have expired or been replaced by a newer link. Ask MCCIA for a new one."
                : "Please check your internet and try again in a moment."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-9 w-1/2" />
            <Skeleton className="h-28 w-full" />
          </div>
        )}
      </main>
    </div>
  );
}
