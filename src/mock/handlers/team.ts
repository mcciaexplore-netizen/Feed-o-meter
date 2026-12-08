/** Admin users (super_admin only). */
import type { EndpointId } from "@/lib/contract/endpoints";
import type { AdminRole } from "@/lib/schemas";
import type { AdminUserRow } from "../db";
import { MockError } from "../http";
import { hashPassword } from "../password";
import { audit, nowIso, uuid } from "../util";
import type { Handler } from "./admin";

const pub = ({ password_hash: _p, ...u }: AdminUserRow) => (void _p, u);

export const teamHandlers: Partial<Record<EndpointId, Handler>> = {
  listAdminUsers: ({ d }) => ({ items: [...d.admin_users].sort((a, b) => a.name.localeCompare(b.name)).map(pub) }),
  createAdminUser: ({ d, body, admin }) => {
    const input = body as { name: string; email: string; role: AdminRole; is_active: boolean; password?: string };
    if (d.admin_users.some((u) => u.email.toLowerCase() === input.email.toLowerCase()))
      throw new MockError("CONFLICT", "Someone already uses this email.");
    if (!input.password)
      throw new MockError("VALIDATION_ERROR", "Set a password.", {
        fields: [{ path: "password", message: "Set a password (8 characters or more)." }],
      });
    const row: AdminUserRow = {
      id: uuid(),
      name: input.name,
      email: input.email,
      role: input.role,
      is_active: input.is_active,
      password_hash: hashPassword(input.password),
      created_at: nowIso(),
    };
    d.admin_users.push(row);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "admin_user.create",
      entity_type: "admin_user",
      entity_id: row.id,
      details: { email: row.email, role: row.role },
    });
    return pub(row);
  },
  updateAdminUser: ({ d, params, body, admin }) => {
    const row = d.admin_users.find((u) => u.id === params.id);
    if (!row) throw new MockError("NOT_FOUND");
    const input = body as Partial<{
      name: string;
      email: string;
      role: AdminRole;
      is_active: boolean;
      password: string;
    }>;
    if (row.id === admin!.id && (input.is_active === false || (input.role && input.role !== "super_admin")))
      throw new MockError("CONFLICT", "You cannot remove your own access.");
    if (
      input.email &&
      d.admin_users.some((u) => u.id !== row.id && u.email.toLowerCase() === input.email!.toLowerCase())
    )
      throw new MockError("CONFLICT", "Someone already uses this email.");
    if (input.name !== undefined) row.name = input.name;
    if (input.email !== undefined) row.email = input.email;
    if (input.role !== undefined) row.role = input.role;
    if (input.is_active !== undefined) row.is_active = input.is_active;
    if (input.password) row.password_hash = hashPassword(input.password);
    if (input.is_active === false) d.admin_tokens = d.admin_tokens.filter((t) => t.admin_user_id !== row.id);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "admin_user.update",
      entity_type: "admin_user",
      entity_id: row.id,
      details: { ...input, password: input.password ? "changed" : undefined },
    });
    return pub(row);
  },
};
