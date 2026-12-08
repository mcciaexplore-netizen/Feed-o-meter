"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { teamApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { AdminRole, type AdminUser } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PRODUCT_NAME } from "@/lib/brand";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Badge, Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { PageHeader } from "./AdminShell";
import { Table, Td, Th, errorMessage, fieldErrors } from "./common";

const ROLE_LABEL: Record<AdminRole, string> = { super_admin: "Super admin", admin: "Admin", presenter: "Presenter" };
const ROLE_HELP: Record<AdminRole, string> = {
  super_admin: "Everything, including this screen",
  admin: "Everything except people and deleting programs",
  presenter: "Runs live sessions and sees live results",
};

/** The MCCIA team who can sign in: add a person, change their role, switch their access off. Super admin only. */
export function TeamPage() {
  const { can, user } = useAuth();
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
  const list = useQuery({ queryKey: qk.team, queryFn: () => teamApi.list(), enabled: can("super_admin") });

  if (!can("super_admin"))
    return (
      <>
        <PageHeader title="Team" />
        <Card>
          <EmptyState
            title="Only a super admin can manage the team"
            body="Ask your super admin to change roles or add people."
          />
        </Card>
      </>
    );

  return (
    <>
      <PageHeader
        title="Team"
        description={`The MCCIA people who can sign in to ${PRODUCT_NAME}.`}
        actions={<Button onClick={() => setEditing("new")}>Add person</Button>}
      />
      <Card>
        {list.isError ? (
          <div className="p-4">
            <ErrorNotice message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
          </div>
        ) : list.isPending ? (
          <div className="space-y-3 p-5">
            <Skeleton className="w-2/3" />
            <Skeleton className="w-1/2" />
          </div>
        ) : (
          <Table>
            <thead className="border-b border-ink-100">
              <tr>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th>Access</Th>
                <Th>Added</Th>
                <Th className="text-right">
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {list.data.items.map((u) => (
                <tr key={u.id}>
                  <Td>
                    <span className="font-medium text-navy-900">{u.name}</span>
                    {u.id === user?.id && <span className="ml-2 text-xs text-ink-500">(you)</span>}
                    <span className="block text-xs text-ink-500">{u.email}</span>
                  </Td>
                  <Td>{ROLE_LABEL[u.role]}</Td>
                  <Td>
                    {u.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="danger">Switched off</Badge>}
                  </Td>
                  <Td className="text-ink-600">{formatDate(u.created_at)}</Td>
                  <Td className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(u)} aria-label={`Edit ${u.name}`}>
                      Edit
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {editing && (
        <UserDialog
          user={editing === "new" ? null : editing}
          self={editing !== "new" && editing.id === user?.id}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function UserDialog({ user, self, onClose }: { user: AdminUser | null; self: boolean; onClose(): void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    role: user?.role ?? ("admin" as AdminRole),
    active: user?.is_active ?? true,
    password: "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => {
      const base = { name: form.name.trim(), email: form.email.trim(), role: form.role, is_active: form.active };
      const password = form.password ? { password: form.password } : {};
      return user ? teamApi.update(user.id, { ...base, ...password }) : teamApi.create({ ...base, ...password });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.team });
      toast(user ? "Saved" : `${form.name.trim()} added`);
      onClose();
    },
    onError: (e) => {
      setErrs(fieldErrors(e));
      setProblem(Object.keys(fieldErrors(e)).length ? null : errorMessage(e));
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setErrs({});
    setProblem(null);
    if (!user && form.password.length < 8) return setErrs({ password: "Use at least 8 characters." });
    if (form.password && form.password.length < 8) return setErrs({ password: "Use at least 8 characters." });
    save.mutate();
  }

  return (
    <Dialog open onClose={onClose} title={user ? `Edit ${user.name}` : "Add a team member"} className="max-w-lg">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <TextField
          label="Name"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          error={errs.name}
          autoFocus
        />
        <TextField
          label="Email"
          type="email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={errs.email}
          hint="They sign in with this email"
        />
        <SelectField
          label="Role"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value as AdminRole })}
          disabled={self}
          hint={self ? "You cannot change your own role" : ROLE_HELP[form.role]}
        >
          {AdminRole.options.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </SelectField>
        <TextField
          label={user ? "New password (leave empty to keep the current one)" : "Password"}
          type="password"
          required={!user}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errs.password}
          hint="At least 8 characters"
          autoComplete="new-password"
        />
        {user && (
          <label className="flex items-center gap-2 text-sm text-ink-800">
            <input
              type="checkbox"
              className="accent-brand-500"
              checked={form.active}
              disabled={self}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Can sign in{self ? " (you cannot switch yourself off)" : ""}
          </label>
        )}
        {problem && (
          <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700">
            {problem}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {user ? "Save" : "Add person"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
