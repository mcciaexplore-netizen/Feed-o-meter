"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { companiesApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { Company } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { PageHeader } from "./AdminShell";
import { ImageField } from "./ImageField";
import { SearchInput, Table, Td, Th, errorMessage, fieldErrors } from "./common";

export function CompaniesPage() {
  const { can } = useAuth();
  const canEdit = can("super_admin", "admin");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Company | "new" | null>(null);
  const [deleting, setDeleting] = useState<Company | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({
    queryKey: qk.companies({ q }),
    queryFn: () => companiesApi.list({ q: q || undefined, page_size: 200 }),
  });
  const del = useMutation({
    mutationFn: (id: string) => companiesApi.remove(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["companies"] });
      toast("Company deleted");
      setDeleting(null);
    },
    onError: (e) => {
      toast(errorMessage(e), "error");
      setDeleting(null);
    },
  });

  return (
    <>
      <PageHeader
        title="Companies"
        description="Client companies whose employees attend programs."
        actions={canEdit && <Button onClick={() => setEditing("new")}>New company</Button>}
      />
      <Card>
        <div className="border-b border-ink-100 p-4">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Search by name or city"
            label="Search companies"
            className="max-w-sm"
          />
        </div>
        {list.isError ? (
          <div className="p-4">
            <ErrorNotice message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
          </div>
        ) : list.isPending ? (
          <div className="space-y-3 p-5">
            <Skeleton className="w-2/3" />
            <Skeleton className="w-1/2" />
          </div>
        ) : list.data.items.length === 0 ? (
          <EmptyState
            title={q ? "No companies match your search" : "No companies yet"}
            body={q ? "Try another name." : "Add the client companies you run programs for."}
            action={canEdit && !q && <Button onClick={() => setEditing("new")}>New company</Button>}
          />
        ) : (
          <Table>
            <thead className="border-b border-ink-100">
              <tr>
                <Th>Company</Th>
                <Th>Industry</Th>
                <Th>City</Th>
                <Th>Contact</Th>
                <Th className="text-right">Programs</Th>
                {canEdit && (
                  <Th className="text-right">
                    <span className="sr-only">Actions</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {list.data.items.map((c) => (
                <tr key={c.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      {c.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.logo_url} alt="" className="size-8 rounded object-contain ring-1 ring-ink-200" />
                      ) : (
                        <span
                          aria-hidden
                          className="grid size-8 place-items-center rounded bg-navy-50 text-xs font-semibold text-navy-700"
                        >
                          {c.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span className="font-medium text-navy-900">{c.name}</span>
                    </div>
                  </Td>
                  <Td>{c.industry ?? "–"}</Td>
                  <Td>{c.city ?? "–"}</Td>
                  <Td>
                    {c.contact_name ?? "–"}
                    {c.contact_email && <span className="block text-xs text-ink-500">{c.contact_email}</span>}
                  </Td>
                  <Td className="text-right tabular-nums">{c.program_count}</Td>
                  {canEdit && (
                    <Td className="text-right whitespace-nowrap">
                      <Link
                        href={`/admin/companies/${c.id}/report`}
                        aria-label={`Report for ${c.name}`}
                        className="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-navy-800 hover:bg-navy-50"
                      >
                        Report
                      </Link>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-danger-700"
                        onClick={() => setDeleting(c)}
                        aria-label={`Delete ${c.name}`}
                      >
                        Delete
                      </Button>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {editing && <CompanyDialog company={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        loading={del.isPending}
        title={`Delete ${deleting?.name ?? "company"}?`}
        body="This cannot be undone. Companies that have programs cannot be deleted."
        confirmLabel="Delete company"
      />
    </>
  );
}

export function CompanyDialog({
  company,
  onClose,
  onSaved,
}: {
  company: Company | null;
  onClose(): void;
  onSaved?(c: Company): void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({
    name: company?.name ?? "",
    industry: company?.industry ?? "",
    city: company?.city ?? "",
    contact_name: company?.contact_name ?? "",
    contact_email: company?.contact_email ?? "",
    contact_phone: company?.contact_phone ?? "",
    logo_url: company?.logo_url ?? null,
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        industry: form.industry.trim() || null,
        city: form.city.trim() || null,
        contact_name: form.contact_name.trim() || null,
        contact_email: form.contact_email.trim() || null,
        contact_phone: form.contact_phone.trim() || null,
        logo_url: form.logo_url,
      };
      return company ? companiesApi.update(company.id, body) : companiesApi.create(body);
    },
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ["companies"] });
      toast(company ? "Company saved" : "Company added");
      onSaved?.(c);
      onClose();
    },
  });
  const errs = fieldErrors(save.error);
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }
  return (
    <Dialog open onClose={onClose} title={company ? `Edit ${company.name}` : "New company"} className="max-w-lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Company name" required value={form.name} onChange={set("name")} error={errs.name} autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Industry" value={form.industry} onChange={set("industry")} />
          <TextField label="City" value={form.city} onChange={set("city")} />
        </div>
        <TextField
          label="Contact name"
          value={form.contact_name}
          onChange={set("contact_name")}
          hint="HR or training contact"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Contact email"
            type="email"
            value={form.contact_email}
            onChange={set("contact_email")}
            error={errs.contact_email}
          />
          <TextField
            label="Contact phone"
            type="tel"
            value={form.contact_phone}
            onChange={set("contact_phone")}
            error={errs.contact_phone}
          />
        </div>
        <ImageField
          label="Logo"
          value={form.logo_url}
          onChange={(url) => setForm((f) => ({ ...f, logo_url: url }))}
          hint="Shown next to the MCCIA logo when a program turns it on."
        />
        {save.isError && !Object.keys(errs).length && (
          <ErrorNotice title="Not saved" message={errorMessage(save.error)} />
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!form.name.trim()}>
            {company ? "Save" : "Add company"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
