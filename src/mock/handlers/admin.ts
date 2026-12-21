import type { CompanyInput, ProgramInput, TrainerInput } from "@/lib/schemas";
import { cleanMobile } from "@/lib/rules/mobile";
import { nameMatch } from "@/lib/rules/text";
import type { EndpointId } from "@/lib/contract/endpoints";
import type { ParticipantRow, ProgramParticipantRow } from "../db";
import { MockError, rateLimit, rateLimitCheck, rateLimitFail, type Ctx } from "../http";
import { verifyPassword } from "../password";
import { SEED_ADMIN } from "../seed";
import { SIGNED_SESSION_HOURS, signSession, signedSessionsOn } from "../signedSession";
import { audit, hashToken, newAccessToken, newAdminToken, nowIso, tokenExpiry, uuid } from "../util";
import {
  average,
  linkStatus,
  linkUrl,
  toCompany,
  toDeck,
  toDeckWithSlides,
  toProgram,
  toProgramParticipant,
  toSession,
  toTrainer,
  trainerRatingValues,
} from "../views";

export type Handler = (ctx: Ctx) => unknown;

function paginate<T>(items: T[], query: Record<string, unknown>) {
  const page = Number(query.page ?? 1) || 1;
  const page_size = Number(query.page_size ?? 50) || 50;
  return { items: items.slice((page - 1) * page_size, page * page_size), total: items.length, page, page_size };
}

const contains = (hay: string | null | undefined, q: unknown) =>
  !q || (hay ?? "").toLowerCase().includes(String(q).toLowerCase());

function need<T>(x: T | undefined, what = "NOT_FOUND" as const): T {
  if (x === undefined) throw new MockError(what);
  return x;
}

/** Token expiry rule: program end date + 30 days (end of day IST). */

export const adminHandlers: Partial<Record<EndpointId, Handler>> = {
  // ---------- auth ----------
  login: ({ d, body, ip }) => {
    const { email, password } = body as { email: string; password: string };
    const wait = rateLimit(`login:${ip}`, 10, 60_000);
    if (wait) throw new MockError("RATE_LIMITED", undefined, { retry_after_sec: wait });
    // guessing one account's password: after 8 wrong tries in 15 minutes, wait (the right password still gets a turn only after)
    const failKey = `login:fail:${email.toLowerCase()}`;
    const blocked = rateLimitCheck(failKey, 8, 15 * 60_000);
    if (blocked) throw new MockError("RATE_LIMITED", undefined, { retry_after_sec: blocked });
    const user = d.admin_users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    // always run the hash check, even for an unknown email, so the time does not reveal which emails exist
    const ok = verifyPassword(user?.password_hash ?? null, password);
    if (!user || !ok) {
      rateLimitFail(failKey, 15 * 60_000);
      throw new MockError("INVALID_CREDENTIALS");
    }
    if (!user.is_active) throw new MockError("ACCOUNT_DISABLED");
    const expiresMs = Date.now() + SIGNED_SESSION_HOURS * 3600_000;
    const expires_at = new Date(expiresMs).toISOString();
    let token: string;
    if (signedSessionsOn()) {
      token = signSession(user.email, expiresMs); // testing mode without a database: any server copy can check it
    } else {
      token = newAdminToken();
      d.admin_tokens.push({ token, admin_user_id: user.id, expires_at, created_at: nowIso() });
    }
    const { password_hash: _p, ...pub } = user;
    void _p;
    return { token, expires_at, user: pub };
  },
  me_admin: ({ admin }) => {
    const { password_hash: _p, ...pub } = admin!;
    void _p;
    return pub;
  },
  logout: ({ d, req }) => {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    d.admin_tokens = d.admin_tokens.filter((t) => t.token !== token);
    return { ok: true };
  },

  // ---------- dashboard ----------
  dashboard: ({ d }) => {
    const now = new Date();
    const month = now.toISOString().slice(0, 7);
    const ninety = Date.now() - 90 * 864e5;
    const decorate = (s: (typeof d.sessions)[number]) => {
      const p = d.programs.find((x) => x.id === s.program_id)!;
      return {
        session: toSession(d, s),
        program_title: p.title,
        company_name: d.companies.find((c) => c.id === p.company_id)?.name ?? "",
      };
    };
    const recentClosed = d.sessions.filter(
      (s) => s.status === "closed" && s.ended_at && new Date(s.ended_at).getTime() > ninety,
    );
    let expected = 0;
    let responded = 0;
    for (const s of recentClosed) {
      expected += d.program_participants.filter((pp) => pp.program_id === s.program_id && !pp.token_revoked_at).length;
      responded += new Set(d.responses.filter((r) => r.session_id === s.id).map((r) => r.participant_id)).size;
    }
    return {
      programs_this_month: d.programs.filter(
        (p) => p.start_date.slice(0, 7) === month || p.end_date.slice(0, 7) === month,
      ).length,
      average_trainer_rating: average(trainerRatingValues(d, new Set(d.sessions.map((s) => s.id)))),
      response_rate: expected ? Math.round((responded / expected) * 1000) / 1000 : null,
      live_sessions: d.sessions.filter((s) => s.status === "live").map(decorate),
      upcoming_sessions: d.sessions
        .filter((s) => s.status === "draft")
        .filter((s) => {
          const p = d.programs.find((x) => x.id === s.program_id);
          return p && p.end_date >= now.toISOString().slice(0, 10);
        })
        .map(decorate),
      recent_programs: [...d.programs]
        .sort((a, b) => b.start_date.localeCompare(a.start_date))
        .slice(0, 5)
        .map((p) => toProgram(d, p)),
    };
  },

  // ---------- companies ----------
  listCompanies: ({ d, query }) =>
    paginate(
      d.companies
        .filter((c) => contains(c.name, query.q) || contains(c.city, query.q))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => toCompany(d, c)),
      query,
    ),
  getCompany: ({ d, params }) => toCompany(d, need(d.companies.find((c) => c.id === params.id))),
  createCompany: ({ d, body, admin }) => {
    const input = body as CompanyInput;
    if (d.companies.some((c) => c.name.toLowerCase() === input.name.toLowerCase()))
      throw new MockError("CONFLICT", "A company with this name already exists.");
    const row = {
      id: uuid(),
      name: input.name,
      industry: input.industry ?? null,
      city: input.city ?? null,
      contact_name: input.contact_name ?? null,
      contact_email: input.contact_email ?? null,
      contact_phone: input.contact_phone ?? null,
      logo_url: input.logo_url ?? null,
      created_at: nowIso(),
    };
    d.companies.push(row);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "company.create",
      entity_type: "company",
      entity_id: row.id,
    });
    return toCompany(d, row);
  },
  updateCompany: ({ d, params, body }) => {
    const row = need(d.companies.find((c) => c.id === params.id));
    const input = body as Partial<CompanyInput>;
    if (input.name && d.companies.some((c) => c.id !== row.id && c.name.toLowerCase() === input.name!.toLowerCase()))
      throw new MockError("CONFLICT", "A company with this name already exists.");
    Object.assign(row, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
    return toCompany(d, row);
  },
  deleteCompany: ({ d, params, admin }) => {
    const row = need(d.companies.find((c) => c.id === params.id));
    if (d.programs.some((p) => p.company_id === row.id))
      throw new MockError("CONFLICT", "This company has programs. Delete or move them first.");
    d.companies = d.companies.filter((c) => c.id !== row.id);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "company.delete",
      entity_type: "company",
      entity_id: row.id,
      details: { name: row.name },
    });
    return { ok: true };
  },

  // ---------- trainers ----------
  listTrainers: ({ d, query }) =>
    paginate(
      d.trainers
        .filter((t) => contains(t.name, query.q) || contains(t.organisation, query.q))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((t) => toTrainer(d, t)),
      query,
    ),
  getTrainer: ({ d, params }) => toTrainer(d, need(d.trainers.find((t) => t.id === params.id))),
  createTrainer: ({ d, body }) => {
    const input = body as TrainerInput;
    const row = {
      id: uuid(),
      name: input.name,
      email: input.email ?? null,
      phone: input.phone ?? null,
      organisation: input.organisation ?? null,
      expertise: input.expertise ?? [],
      created_at: nowIso(),
    };
    d.trainers.push(row);
    return toTrainer(d, row);
  },
  updateTrainer: ({ d, params, body }) => {
    const row = need(d.trainers.find((t) => t.id === params.id));
    Object.assign(row, Object.fromEntries(Object.entries(body as object).filter(([, v]) => v !== undefined)));
    return toTrainer(d, row);
  },
  deleteTrainer: ({ d, params, admin }) => {
    const row = need(d.trainers.find((t) => t.id === params.id));
    if (d.program_trainers.some((pt) => pt.trainer_id === row.id))
      throw new MockError("CONFLICT", "This trainer is assigned to a program.");
    d.trainers = d.trainers.filter((t) => t.id !== row.id);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "trainer.delete",
      entity_type: "trainer",
      entity_id: row.id,
      details: { name: row.name },
    });
    return { ok: true };
  },

  // ---------- programs ----------
  listPrograms: ({ d, query }) => {
    const items = d.programs
      .filter((p) => !query.company_id || p.company_id === query.company_id)
      .filter(
        (p) =>
          !query.trainer_id ||
          d.program_trainers.some((pt) => pt.program_id === p.id && pt.trainer_id === query.trainer_id),
      )
      .filter((p) => !query.status || p.status === query.status)
      // the date filter matches the day a program starts, so picking 22 Dec lists the programs that begin on
      // 22 Dec, and a day with nothing starting lists nothing (ongoing courses that began earlier are not shown)
      .filter((p) => !query.from || p.start_date >= String(query.from))
      .filter((p) => !query.to || p.start_date <= String(query.to))
      .filter((p) => contains(p.title, query.q))
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((p) => toProgram(d, p));
    return paginate(items, query);
  },
  getProgram: ({ d, params }) => toProgram(d, need(d.programs.find((p) => p.id === params.id))),
  getProgramByExternalId: ({ d, params }) =>
    toProgram(d, need(d.programs.find((p) => p.external_program_id === params.externalId))),
  createProgram: ({ d, body, admin }) => {
    const input = body as ProgramInput;
    if (input.company_id) need(d.companies.find((c) => c.id === input.company_id));
    for (const t of input.trainers) need(d.trainers.find((x) => x.id === t.trainer_id));
    if (input.external_program_id && d.programs.some((p) => p.external_program_id === input.external_program_id))
      throw new MockError("CONFLICT", "Another program already uses this registration portal program id.");
    const row = {
      id: uuid(),
      external_program_id: input.external_program_id ?? null,
      title: input.title,
      company_id: input.company_id ?? null,
      start_date: input.start_date,
      end_date: input.end_date,
      venue: input.venue ?? null,
      delivery_mode: input.delivery_mode,
      status: input.status,
      show_client_logo: input.show_client_logo,
      created_by: admin!.id,
      created_at: nowIso(),
    };
    d.programs.push(row);
    for (const t of input.trainers)
      d.program_trainers.push({ program_id: row.id, trainer_id: t.trainer_id, role: t.role });
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "program.create",
      entity_type: "program",
      entity_id: row.id,
    });
    return toProgram(d, row);
  },
  updateProgram: ({ d, params, body }) => {
    const row = need(d.programs.find((p) => p.id === params.id));
    const { trainers, ...input } = body as Partial<ProgramInput>;
    if (input.company_id) need(d.companies.find((c) => c.id === input.company_id));
    if (
      input.external_program_id &&
      d.programs.some((p) => p.id !== row.id && p.external_program_id === input.external_program_id)
    )
      throw new MockError("CONFLICT", "Another program already uses this registration portal program id.");
    const next = { ...row, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) };
    if (next.end_date < next.start_date)
      throw new MockError("VALIDATION_ERROR", "End date must be on or after the start date.", {
        fields: [{ path: "end_date", message: "End date must be on or after the start date" }],
      });
    Object.assign(row, next);
    if (trainers) {
      for (const t of trainers) need(d.trainers.find((x) => x.id === t.trainer_id));
      d.program_trainers = d.program_trainers.filter((pt) => pt.program_id !== row.id);
      for (const t of trainers) d.program_trainers.push({ program_id: row.id, trainer_id: t.trainer_id, role: t.role });
    }
    return toProgram(d, row);
  },
  deleteProgram: ({ d, params, admin }) => {
    const row = need(d.programs.find((p) => p.id === params.id));
    const sessionIds = new Set(d.sessions.filter((s) => s.program_id === row.id).map((s) => s.id));
    if (d.responses.some((r) => sessionIds.has(r.session_id)))
      throw new MockError("CONFLICT", "This program has responses and cannot be deleted.");
    d.sessions = d.sessions.filter((s) => s.program_id !== row.id);
    d.program_trainers = d.program_trainers.filter((pt) => pt.program_id !== row.id);
    d.program_participants = d.program_participants.filter((pp) => pp.program_id !== row.id);
    d.programs = d.programs.filter((p) => p.id !== row.id);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "program.delete",
      entity_type: "program",
      entity_id: row.id,
      details: { title: row.title },
    });
    return { ok: true };
  },

  // ---------- participants and links ----------
  listProgramParticipants: ({ d, params, query, baseUrl }) => {
    need(d.programs.find((p) => p.id === params.id));
    const items = d.program_participants
      .filter((pp) => pp.program_id === params.id)
      .map((pp) => toProgramParticipant(d, pp, baseUrl))
      .filter(
        (x) =>
          contains(x.participant.full_name, query.q) ||
          contains(x.participant.mobile, query.q) ||
          contains(x.participant.employee_code, query.q),
      )
      .sort((a, b) => a.participant.full_name.localeCompare(b.participant.full_name));
    return { items, total: items.length };
  },
  syncProgramParticipants: ({ d, params, body, admin }) => {
    const program = need(d.programs.find((p) => p.id === params.id));
    const input = body as {
      participants: Array<{
        registration_id?: string | null;
        external_participant_id?: string | null;
        full_name: string;
        mobile: string;
        email?: string | null;
        employee_code?: string | null;
        department?: string | null;
        designation?: string | null;
      }>;
      remove_missing: boolean;
    };
    const res = {
      created: 0,
      updated: 0,
      unchanged: 0,
      removed: 0,
      errors: [] as { index: number; registration_id: string | null; code: string; message: string }[],
    };
    const seen = new Set<string>();
    const ts = nowIso();
    input.participants.forEach((row, index) => {
      const mobile = cleanMobile(row.mobile);
      if (!mobile) {
        res.errors.push({
          index,
          registration_id: row.registration_id ?? null,
          code: "MOBILE_INVALID",
          message: `Mobile "${row.mobile}" is not a valid 10 digit number`,
        });
        return;
      }
      // Who is this row? Two rules only, and a mobile number on its own is never one of them (offices share numbers):
      // 1. the portal's per-person id: the same person, also across programs
      let person: ParticipantRow | undefined = row.external_participant_id
        ? d.participants.find((x) => x.external_participant_id === row.external_participant_id)
        : undefined;
      let pp: ProgramParticipantRow | undefined = person
        ? d.program_participants.find((x) => x.program_id === program.id && x.participant_id === person!.id)
        : undefined;
      // 2. no id: the same name AND the same mobile already enrolled in this program is the same person listed again,
      //    so pushing or importing a list twice never creates duplicates. registration_id is only a group label.
      if (!person) {
        const same = d.program_participants.find((x) => {
          if (x.program_id !== program.id || x.linked_into_id) return false;
          const q = d.participants.find((y) => y.id === x.participant_id);
          return !!q && q.mobile === mobile && nameMatch(row.full_name, q.full_name) === "exact";
        });
        if (same) {
          pp = same;
          person = d.participants.find((y) => y.id === same.participant_id);
        }
      }
      const fields = {
        full_name: row.full_name,
        mobile,
        email: row.email ?? null,
        employee_code: row.employee_code ?? null,
        department: row.department ?? null,
        designation: row.designation ?? null,
      };
      const registration = row.registration_id ?? null;
      let changed = false;
      if (!person) {
        person = {
          id: uuid(),
          external_participant_id: row.external_participant_id ?? null,
          company_id: program.company_id,
          source: "registration",
          created_at: ts,
          ...fields,
        };
        d.participants.push(person);
        changed = true;
      } else {
        const before = JSON.stringify(person);
        Object.assign(
          person,
          fields,
          row.external_participant_id ? { external_participant_id: row.external_participant_id } : {},
          person.source === "walk_in" ? { source: "registration" } : {},
        );
        if (!person.company_id) person.company_id = program.company_id;
        changed = before !== JSON.stringify(person);
      }
      if (!pp) pp = d.program_participants.find((x) => x.program_id === program.id && x.participant_id === person!.id);
      if (!pp) {
        pp = {
          id: uuid(),
          program_id: program.id,
          participant_id: person.id,
          external_registration_id: registration,
          enrolment_source: "registration",
          access_token: newAccessToken(),
          token_expires_at: tokenExpiry(program.end_date),
          token_revoked_at: null,
          link_sent_at: null,
          first_opened_at: null,
          wrong_person_reported_at: null,
          join_code_used_at: null,
          needs_review: false,
          review_reason: null,
          linked_into_id: null,
          linked_at: null,
          linked_by: null,
          created_at: ts,
        };
        d.program_participants.push(pp);
        res.created += 1;
      } else {
        const before = JSON.stringify(pp);
        if (registration !== null) pp.external_registration_id = registration;
        pp.enrolment_source = "registration";
        if (pp.token_revoked_at && input.remove_missing) {
          // re-added after removal: new token
          d.revoked_access_tokens.push({
            token_hash: hashToken(pp.access_token),
            program_participant_id: pp.id,
            revoked_at: pp.token_revoked_at,
          });
          pp.access_token = newAccessToken();
          pp.token_revoked_at = null;
        }
        if (changed || before !== JSON.stringify(pp)) res.updated += 1;
        else res.unchanged += 1;
      }
      seen.add(pp.id);
    });
    if (input.remove_missing) {
      for (const pp of d.program_participants) {
        if (
          pp.program_id === program.id &&
          pp.enrolment_source === "registration" &&
          !seen.has(pp.id) &&
          !pp.token_revoked_at
        ) {
          pp.token_revoked_at = ts;
          res.removed += 1;
        }
      }
    }
    audit(d, {
      actor_type: admin ? "admin" : "portal",
      actor_id: admin?.id ?? null,
      action: "participants.sync",
      entity_type: "program",
      entity_id: program.id,
      details: { ...res, errors: res.errors.length },
    });
    return res;
  },
  listProgramLinks: ({ d, params, baseUrl }) => {
    need(d.programs.find((p) => p.id === params.id));
    return {
      program_id: params.id,
      items: d.program_participants
        .filter((pp) => pp.program_id === params.id && !pp.token_revoked_at)
        .map((pp) => {
          const person = d.participants.find((x) => x.id === pp.participant_id)!;
          return {
            program_participant_id: pp.id,
            registration_id: pp.external_registration_id,
            full_name: person.full_name,
            mobile: person.mobile,
            link_url: linkUrl(baseUrl, pp.access_token),
            token_expires_at: pp.token_expires_at,
            link_status: linkStatus(pp),
          };
        }),
    };
  },
  markLinksSent: ({ d, params, body }) => {
    need(d.programs.find((p) => p.id === params.id));
    const { program_participant_ids, sent_at } = body as { program_participant_ids: string[]; sent_at?: string };
    for (const pp of d.program_participants)
      if (pp.program_id === params.id && program_participant_ids.includes(pp.id)) pp.link_sent_at = sent_at ?? nowIso();
    return { ok: true };
  },
  regenerateToken: ({ d, params, admin, baseUrl }) => {
    const pp = need(
      d.program_participants.find((x) => x.program_id === params.id && x.participant_id === params.participantId),
    );
    const person = d.participants.find((x) => x.id === pp.participant_id)!;
    const program = d.programs.find((p) => p.id === pp.program_id)!;
    const ts = nowIso();
    d.revoked_access_tokens.push({
      token_hash: hashToken(pp.access_token),
      program_participant_id: pp.id,
      revoked_at: ts,
    });
    for (const jt of d.join_tokens) if (jt.program_participant_id === pp.id && !jt.revoked_at) jt.revoked_at = ts;
    pp.access_token = newAccessToken();
    pp.token_revoked_at = null;
    pp.token_expires_at = tokenExpiry(program.end_date);
    pp.link_sent_at = null;
    pp.first_opened_at = null;
    pp.wrong_person_reported_at = null;
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "participant.regenerate_token",
      entity_type: "program_participant",
      entity_id: pp.id,
    });
    return {
      link: {
        program_participant_id: pp.id,
        registration_id: pp.external_registration_id,
        full_name: person.full_name,
        mobile: person.mobile,
        link_url: linkUrl(baseUrl, pp.access_token),
        token_expires_at: pp.token_expires_at,
        link_status: linkStatus(pp),
      },
    };
  },

  // ---------- decks (read) ----------
  listDecks: ({ d, query }) => {
    const tpl = query.template === undefined ? undefined : query.template === "true";
    return {
      items: d.decks
        .filter((x) => tpl === undefined || x.is_template === tpl)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .map((x) => toDeck(d, x)),
    };
  },
  getDeck: ({ d, params }) => toDeckWithSlides(d, need(d.decks.find((x) => x.id === params.id))),

  // ---------- sessions (read) ----------
  listProgramSessions: ({ d, params }) => {
    need(d.programs.find((p) => p.id === params.id));
    return {
      items: d.sessions
        .filter((s) => s.program_id === params.id)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((s) => toSession(d, s)),
    };
  },
  getSession: ({ d, params }) => toSession(d, need(d.sessions.find((s) => s.id === params.id))),
};

export { SEED_ADMIN };
