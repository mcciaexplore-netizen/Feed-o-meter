/**
 * The first data of a real installation: the three starting templates and one admin. Nothing else: no demo companies,
 * programs, people or sessions, no test logins.
 */
import type { MockDb } from "./db";
import { hashPassword } from "./password";
import { buildSeed } from "./seed";
import { nowIso, uuid } from "./util";

export interface FirstAdmin {
  name: string;
  email: string;
  password: string;
}

export const MIN_PASSWORD_LENGTH = 8;

/** The first admin, from MCCIA_ADMIN_EMAIL / MCCIA_ADMIN_PASSWORD / MCCIA_ADMIN_NAME. */
export function firstAdminFromEnv(env: Record<string, string | undefined> = process.env): FirstAdmin {
  const email = env.MCCIA_ADMIN_EMAIL?.trim() ?? "";
  const password = env.MCCIA_ADMIN_PASSWORD ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < MIN_PASSWORD_LENGTH)
    throw new Error(
      "First start: the database is new, so it needs a first admin. Set MCCIA_ADMIN_EMAIL and MCCIA_ADMIN_PASSWORD " +
        `(${MIN_PASSWORD_LENGTH} characters or more), or start the app with START-APP.bat, which asks for them. Nothing was created.`,
    );
  return { name: env.MCCIA_ADMIN_NAME?.trim() || "Administrator", email, password };
}

export function buildProductionSeed(admin: FirstAdmin): MockDb {
  const demo = buildSeed();
  const templateIds = new Set(demo.decks.filter((d) => d.is_template).map((d) => d.id));
  const slides = demo.slides.filter((s) => templateIds.has(s.deck_id));
  const slideIds = new Set(slides.map((s) => s.id));
  const ts = nowIso();
  return {
    schema_version: demo.schema_version,
    seeded_at: ts,
    admin_users: [
      {
        id: uuid(),
        name: admin.name,
        email: admin.email,
        role: "super_admin",
        is_active: true,
        password_hash: hashPassword(admin.password),
        created_at: ts,
      },
    ],
    admin_tokens: [],
    companies: [],
    trainers: [],
    programs: [],
    program_trainers: [],
    participants: [],
    program_participants: [],
    revoked_access_tokens: [],
    join_tokens: [],
    decks: demo.decks.filter((d) => templateIds.has(d.id)),
    slides,
    slide_options: demo.slide_options.filter((o) => slideIds.has(o.slide_id)),
    media_assets: [],
    sessions: [],
    session_slide_state: [],
    session_participations: [],
    responses: [],
    response_items: [],
    qna_questions: [],
    qna_upvotes: [],
    trainer_view_tokens: [],
    event_feedback_forms: [],
    devteam_feedback_participants: [],
    event_feedback_stats: [],
    audit_log: [],
  };
}
