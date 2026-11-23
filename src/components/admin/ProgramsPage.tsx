"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { companiesApi, programsApi, trainersApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { ProgramStatus } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatDateRange } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { SelectField, TextField } from "@/components/ui/Field";
import { PageHeader } from "./AdminShell";
import { ProgramDialog } from "./ProgramDialog";
import { PROGRAM_STATUS_LABEL, ProgramStatusBadge } from "./programUi";
import { SearchInput, Table, Td, Th, errorMessage } from "./common";

export function ProgramsPage() {
  const { can } = useAuth();
  const router = useRouter();
  const [filters, setFilters] = useState({ q: "", company_id: "", trainer_id: "", status: "", from: "", to: "" });
  const [creating, setCreating] = useState(false);
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Record<string, string>;
  const list = useQuery({
    queryKey: qk.programs(query),
    queryFn: () => programsApi.list({ ...query, page_size: 200 } as never),
  });
  const companies = useQuery({
    queryKey: qk.companies({ all: true }),
    queryFn: () => companiesApi.list({ page_size: 200 }),
  });
  const trainers = useQuery({
    queryKey: qk.trainers({ all: true }),
    queryFn: () => trainersApi.list({ page_size: 200 }),
  });
  const set = (k: keyof typeof filters) => (v: string) => setFilters((f) => ({ ...f, [k]: v }));
  const filtered = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHeader
        title="Programs"
        description="Capacity Building Programs: one training for one company."
        actions={can("super_admin", "admin") && <Button onClick={() => setCreating(true)}>New program</Button>}
      />
      <Card>
        <div className="grid gap-3 border-b border-ink-100 p-4 md:grid-cols-3 lg:grid-cols-6">
          <SearchInput
            value={filters.q}
            onChange={set("q")}
            placeholder="Search title"
            label="Search programs"
            className="self-end lg:col-span-2"
          />
          <SelectField label="Company" value={filters.company_id} onChange={(e) => set("company_id")(e.target.value)}>
            <option value="">All companies</option>
            {companies.data?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Trainer" value={filters.trainer_id} onChange={(e) => set("trainer_id")(e.target.value)}>
            <option value="">All trainers</option>
            {trainers.data?.items.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Status" value={filters.status} onChange={(e) => set("status")(e.target.value)}>
            <option value="">Any status</option>
            {ProgramStatus.options.map((s) => (
              <option key={s} value={s}>
                {PROGRAM_STATUS_LABEL[s]}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-2 gap-2 md:col-span-3 lg:col-span-6">
            <TextField label="From" type="date" value={filters.from} onChange={(e) => set("from")(e.target.value)} />
            <TextField label="To" type="date" value={filters.to} onChange={(e) => set("to")(e.target.value)} />
          </div>
          {filtered && (
            <div className="md:col-span-3 lg:col-span-6">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setFilters({ q: "", company_id: "", trainer_id: "", status: "", from: "", to: "" })}
              >
                Clear filters
              </Button>
            </div>
          )}
        </div>
        {list.isError ? (
          <div className="p-4">
            <ErrorNotice message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
          </div>
        ) : list.isPending ? (
          <div className="space-y-3 p-5">
            <Skeleton className="w-3/4" />
            <Skeleton className="w-2/3" />
          </div>
        ) : list.data.items.length === 0 ? (
          <EmptyState
            title={filtered ? "No programs match these filters" : "No programs yet"}
            body={filtered ? undefined : "Create a program, then add sessions and participants to it."}
            action={
              !filtered && can("super_admin", "admin") && <Button onClick={() => setCreating(true)}>New program</Button>
            }
          />
        ) : (
          <Table>
            <thead className="border-b border-ink-100">
              <tr>
                <Th>Program</Th>
                <Th>Company</Th>
                <Th>Dates</Th>
                <Th>Trainers</Th>
                <Th className="text-right">Participants</Th>
                <Th className="text-right">Sessions</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {list.data.items.map((p) => (
                <tr
                  key={p.id}
                  className="cursor-pointer hover:bg-ink-50"
                  onClick={() => router.push(`/admin/programs/${p.id}`)}
                >
                  <Td>
                    <Link
                      href={`/admin/programs/${p.id}`}
                      className="font-medium text-navy-900 hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {p.title}
                    </Link>
                    {p.external_program_id && (
                      <span className="block text-xs text-ink-500">{p.external_program_id}</span>
                    )}
                  </Td>
                  <Td>{p.company.name}</Td>
                  <Td className="whitespace-nowrap">{formatDateRange(p.start_date, p.end_date)}</Td>
                  <Td>{p.trainers.map((t) => t.name).join(", ") || "–"}</Td>
                  <Td className="text-right tabular-nums">{p.participant_count}</Td>
                  <Td className="text-right tabular-nums">{p.session_count}</Td>
                  <Td>
                    <ProgramStatusBadge status={p.status} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && (
        <ProgramDialog
          program={null}
          onClose={() => setCreating(false)}
          onSaved={(p) => router.push(`/admin/programs/${p.id}`)}
        />
      )}
    </>
  );
}
