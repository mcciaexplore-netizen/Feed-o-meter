/**
 * Generates the backend handover docs from the code, so they always match:
 *   docs/openapi.yaml            OpenAPI 3.1, from src/lib/contract/endpoints.ts + Zod schemas
 *   docs/API-CONTRACT.md         readable version with examples
 *   docs/DATABASE-SCHEMA.md      only the section between the GENERATED markers (settings + answer JSON)
 *
 * Examples come from running the mock handlers on fresh seed data (fixed clock and ids), or from
 * scripts/contract-examples.ts for endpoints whose mock arrives later. All examples are validated.
 *
 * Run: npm run docs
 */
import nodeCrypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z as Z } from "zod";
import { eventFeedbackHandlers } from "../src/mock/handlers/eventFeedback";
import { reportHandlers } from "../src/mock/handlers/reports";

// ---------- deterministic ids, tokens and clock (so the docs do not change on every run) ----------
let uuidCounter = 0;
nodeCrypto.randomUUID = (() => {
  uuidCounter += 1;
  const hex = nodeCrypto.createHash("sha256").update(`pulse-doc-${uuidCounter}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}` as `${string}-${string}-${string}-${string}-${string}`;
}) as typeof nodeCrypto.randomUUID;
let byteCounter = 0;
const realRandomBytes = nodeCrypto.randomBytes;
(nodeCrypto as { randomBytes: unknown }).randomBytes = (n: number) => {
  byteCounter += 1;
  const out = Buffer.alloc(n);
  for (let i = 0; i < n; i += 32)
    nodeCrypto.createHash("sha256").update(`bytes-${byteCounter}-${i}`).digest().copy(out, i);
  return out;
};
void realRandomBytes;
const FIXED_NOW = Date.parse("2026-12-01T05:30:00.000Z");
const RealDate = Date;
class FixedDate extends RealDate {
  constructor(...args: ConstructorParameters<typeof Date> | []) {
    if (args.length === 0) super(FIXED_NOW);
    else super(...(args as ConstructorParameters<typeof Date>));
  }
  static now() {
    return FIXED_NOW;
  }
}
globalThis.Date = FixedDate as DateConstructor;

const ROOT = path.resolve(import.meta.dirname, "..");
const DOCS = path.join(ROOT, "docs");

async function main() {
  const { z } = await import("zod");
  const YAML = await import("yaml");
  const { endpoints, commonErrors, BUILD_GROUPS } = await import("../src/lib/contract/endpoints");
  type EndpointDef = import("../src/lib/contract/endpoints").EndpointDef;
  const S = await import("../src/lib/schemas");
  const { buildSeed } = await import("../src/mock/seed");
  const { adminHandlers } = await import("../src/mock/handlers/admin");
  const { participantHandlers } = await import("../src/mock/handlers/participant");
  const { walkinHandlers } = await import("../src/mock/handlers/walkins");
  const { deckHandlers } = await import("../src/mock/handlers/decks");
  const { teamHandlers } = await import("../src/mock/handlers/team");
  const { liveHandlers } = await import("../src/mock/handlers/live");
  const { laterPhaseExamples } = await import("./contract-examples");
  const { ERROR_CODES } = S;

  const entries = Object.entries(endpoints) as [string, EndpointDef][];

  // ---------- 1. make sure every request/response schema has a component id ----------
  const reg = z.globalRegistry;
  const idOf = (schema: Z.ZodType) => reg.get(schema)?.id as string | undefined;
  const pascal = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  for (const [id, def] of entries) {
    if (def.body && !idOf(def.body)) reg.add(def.body, { id: `${pascal(id)}Request` });
    if (!idOf(def.response)) reg.add(def.response, { id: `${pascal(id)}Response` });
    if (def.query && !idOf(def.query)) reg.add(def.query, { id: `${pascal(id)}Query` });
  }

  const uri = (id: string) => `#/components/schemas/${id}`;
  const clean = (o: Record<string, unknown>) => {
    const { $schema: _s, id: _i, $id: _d, ...rest } = o;
    void _s;
    void _i;
    void _d;
    return rest;
  };
  const outSchemas = (
    z.toJSONSchema(reg, { uri, io: "output", unrepresentable: "any" }) as {
      schemas: Record<string, Record<string, unknown>>;
    }
  ).schemas;
  const inSchemas = (
    z.toJSONSchema(reg, { uri, io: "input", unrepresentable: "any" }) as {
      schemas: Record<string, Record<string, unknown>>;
    }
  ).schemas;

  // which component ids are reachable from responses (output) vs only from requests (input)
  const refsIn = (node: unknown, acc: Set<string>, src: Record<string, Record<string, unknown>>) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((n) => refsIn(n, acc, src));
    for (const [k, v] of Object.entries(node)) {
      if (k === "$ref" && typeof v === "string" && v.startsWith("#/components/schemas/")) {
        const id = v.slice("#/components/schemas/".length);
        if (!acc.has(id)) {
          acc.add(id);
          refsIn(src[id], acc, src);
        }
      } else refsIn(v, acc, src);
    }
  };
  const responseIds = new Set<string>();
  const requestIds = new Set<string>();
  for (const [, def] of entries) {
    const r = idOf(def.response)!;
    responseIds.add(r);
    refsIn(outSchemas[r], responseIds, outSchemas);
    for (const s of [def.body, def.query]) {
      if (!s) continue;
      const i = idOf(s)!;
      requestIds.add(i);
      refsIn(inSchemas[i], requestIds, inSchemas);
    }
  }
  const components: Record<string, unknown> = {};
  for (const id of Object.keys(outSchemas).sort()) {
    const useInput = requestIds.has(id) && !responseIds.has(id);
    components[id] = clean((useInput ? inSchemas : outSchemas)[id]!);
  }
  // the API error schema and named settings/answer schemas are always included
  components.ApiError = clean(outSchemas.ApiError!);

  // ---------- 2. examples ----------
  const d = buildSeed();
  const BASE = "https://pulse.example.org";
  const admin = d.admin_users[0]!;
  const program1 = d.programs.find((p) => p.title === "Effective Communication")!;
  const program2 = d.programs.find((p) => p.status === "completed")!;
  const pp1 = d.program_participants.find((p) => p.program_id === program1.id)!;
  const person1 = d.participants.find((p) => p.id === pp1.participant_id)!;
  const company = d.companies[0]!;
  const trainer = d.trainers[0]!;
  const fbTpl = d.decks.find((x) => x.is_template && x.template_category === "feedback")!;
  const quizSession = d.sessions.find((s) => s.program_id === program1.id && s.pace_mode === "presenter")!;
  const fbSession = d.sessions.find((s) => s.program_id === program1.id && s.pace_mode === "audience")!;

  type Sample = {
    params?: Record<string, string>;
    query?: Record<string, unknown>;
    body?: unknown;
    as?: "admin" | "participant" | "trainer" | "none";
  };
  const samples: Record<string, Sample> = {
    login: { body: { email: "admin@mccia.test", password: "pulse-admin-1" }, as: "none" },
    me_admin: {},
    logout: {},
    dashboard: {},
    listCompanies: { query: {} },
    getCompany: { params: { id: company.id } },
    createCompany: {
      body: {
        name: "Deccan Precision Tools Pvt Ltd",
        industry: "Engineering",
        city: "Pune",
        contact_name: "Rohit Apte",
        contact_email: "hr@deccan-tools.test",
        contact_phone: "9822000010",
      },
    },
    updateCompany: { params: { id: company.id }, body: { city: "Pimpri-Chinchwad" } },
    listTrainers: { query: {} },
    getTrainer: { params: { id: trainer.id } },
    createTrainer: {
      body: {
        name: "Nandini Gokhale",
        email: "nandini@trainers.test",
        organisation: "Independent",
        expertise: ["Business writing"],
      },
    },
    listPrograms: { query: { status: "scheduled" } },
    getProgram: { params: { id: program1.id } },
    getProgramByExternalId: { params: { externalId: program1.external_program_id! } },
    createProgram: {
      body: {
        title: "Effective Communication",
        company_id: company.id,
        start_date: "2027-01-08",
        end_date: "2027-01-09",
        venue: "MCCIA Trade Tower, Pune",
        delivery_mode: "in_person",
        status: "scheduled",
        show_client_logo: true,
        external_program_id: "CBP-2027-007",
        trainers: [{ trainer_id: trainer.id, role: "lead" }],
      },
    },
    listProgramParticipants: { params: { id: program1.id }, query: {} },
    syncProgramParticipants: {
      params: { id: program1.id },
      body: {
        participants: [
          {
            registration_id: pp1.external_registration_id,
            full_name: person1.full_name,
            mobile: `+91 ${person1.mobile.slice(0, 5)} ${person1.mobile.slice(5)}`,
            department: "Sales",
          },
          {
            registration_id: "REG-118-031",
            full_name: "Neha Joshi",
            mobile: "098220 11223",
            email: "neha.joshi@abc-pvt.test",
            employee_code: "ABC1031",
            department: "HR",
            designation: "Executive",
          },
          { registration_id: "REG-118-032", full_name: "Ravi Kale", mobile: "12345" },
        ],
        remove_missing: false,
      },
    },
    listProgramLinks: { params: { id: program1.id } },
    markLinksSent: {
      params: { id: program1.id },
      body: { program_participant_ids: [pp1.id], sent_at: "2026-12-12T11:00:00.000Z" },
    },
    regenerateToken: { params: { id: program1.id, participantId: person1.id } },
    listDecks: { query: { template: "true" } },
    getDeck: { params: { id: fbTpl.id } },
    listProgramSessions: { params: { id: program2.id } },
    getSession: { params: { id: fbSession.id } },
    participantMe: { as: "participant" },
    join: {
      body: { join_code: quizSession.join_code, mobile: `0${person1.mobile}`, name: person1.full_name },
      as: "none",
    },
    reportWrongPerson: { body: { note: "This is my colleague's link" }, as: "participant" },
    // phases 4 and 5
    leaderboard: { params: { id: quizSession.id }, query: { limit: 10 } },
    myScore: { params: { id: quizSession.id }, as: "participant" },
    sessionReport: { params: { id: fbSession.id } },
    programReport: { params: { id: program2.id } },
    trainerReport: { params: { id: trainer.id } },
    companyReport: { params: { id: company.id }, query: { include_names: "true" } },
    createTrainerViewLink: { params: { id: trainer.id } },
    trainerViewReport: { as: "trainer" },
    getEventFeedback: { params: { id: program1.id } },
    publishEventFeedback: { params: { id: program1.id }, body: { template_deck_id: fbTpl.id } },
    eventFeedbackForm: { params: { eventId: program1.external_program_id! }, as: "none" },
  };

  const handlers = {
    ...adminHandlers,
    ...participantHandlers,
    ...walkinHandlers,
    ...deckHandlers,
    ...teamHandlers,
    ...liveHandlers,
    ...reportHandlers,
    ...eventFeedbackHandlers,
  } as Record<string, (ctx: unknown) => unknown>;
  const trim = (v: unknown, max = 2): unknown => {
    if (Array.isArray(v)) return v.slice(0, max).map((x) => trim(x, max));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trim(x, max)]));
    return v;
  };
  const examples: Record<string, { request?: unknown; response?: unknown; trimmed?: boolean }> = {};
  const later = laterPhaseExamples(d);
  const problems: string[] = [];

  for (const [id, def] of entries) {
    const sample = samples[id];
    const h = handlers[id];
    if (sample && h) {
      const req = new Request(`${BASE}/api/v1${def.path}`, { method: def.method, headers: { "user-agent": "docs" } });
      const body = sample.body !== undefined && def.body ? def.body.parse(sample.body) : undefined;
      const query = def.query ? def.query.parse(sample.query ?? {}) : {};
      const ctx = {
        req,
        d,
        params: sample.params ?? {},
        query,
        body,
        ip: "203.0.113.10",
        baseUrl: BASE,
        admin: def.auth === "admin" || def.auth === "portal" ? admin : null,
        participant: def.auth === "participant" ? { pp: pp1, source: "whatsapp_link", joinToken: null } : null,
        trainer: def.auth === "trainer" ? trainer : null,
      };
      const result = await h(ctx);
      const check = def.response.safeParse(result);
      if (!check.success) problems.push(`${id}: mock response fails its schema: ${z.prettifyError(check.error)}`);
      const trimmed = JSON.stringify(trim(check.data ?? result)) !== JSON.stringify(check.data ?? result);
      examples[id] = { request: sample.body, response: trim(check.success ? check.data : result), trimmed };
    }
    const hand = later[id];
    if (hand) {
      if (hand.request !== undefined && def.body) {
        const c = def.body.safeParse(hand.request);
        if (!c.success) problems.push(`${id}: example request fails its schema: ${z.prettifyError(c.error)}`);
      }
      if (hand.response !== undefined) {
        const c = def.response.safeParse(hand.response);
        if (!c.success) problems.push(`${id}: example response fails its schema: ${z.prettifyError(c.error)}`);
      }
      const trimmed =
        hand.response !== undefined && JSON.stringify(trim(hand.response, 4)) !== JSON.stringify(hand.response);
      examples[id] = {
        ...(examples[id] ?? {}),
        ...hand,
        response: hand.response !== undefined ? trim(hand.response, 4) : examples[id]?.response,
        trimmed,
      };
    }
  }
  if (problems.length) {
    console.error(problems.join("\n\n"));
    process.exit(1);
  }

  // ---------- 3. OpenAPI ----------
  const AUTH_TEXT: Record<string, string> = {
    public: "Public (no auth)",
    admin: "Admin: `Authorization: Bearer <token>`",
    participant: "Participant: `X-Participant-Token: <token>`",
    trainer: "Trainer read-only link: `X-Trainer-Token: <token>` (from the link `/t/{token}`, not a login)",
    portal: "Registration portal: `X-Api-Key: <portal key>` (or an admin Bearer token, not presenter)",
  };
  const SECURITY: Record<string, unknown[]> = {
    public: [],
    admin: [{ AdminBearer: [] }],
    participant: [{ ParticipantToken: [] }],
    trainer: [{ TrainerToken: [] }],
    portal: [{ PortalKey: [] }, { AdminBearer: [] }],
  };
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [id, def] of entries) {
    const errs = [...new Set([...def.errors, ...commonErrors(def)])];
    const byStatus = new Map<number, string[]>();
    for (const c of errs) {
      const st = ERROR_CODES[c].status;
      byStatus.set(st, [...(byStatus.get(st) ?? []), c]);
    }
    const params: unknown[] = [...def.path.matchAll(/\{(\w+)\}/g)].map((m) => ({
      name: m[1],
      in: "path",
      required: true,
      schema: m[1] === "externalId" ? { type: "string" } : { type: "string", format: "uuid" },
    }));
    if (def.query) {
      const qs = components[idOf(def.query)!] as {
        properties?: Record<string, Record<string, unknown>>;
        required?: string[];
      };
      for (const [name, schema] of Object.entries(qs.properties ?? {})) {
        const { description, ...rest } = schema;
        params.push({
          name,
          in: "query",
          required: qs.required?.includes(name) ?? false,
          schema: rest,
          ...(description ? { description } : {}),
        });
      }
    }
    const ex = examples[id];
    const roleText = def.roles ? ` Roles: ${def.roles.join(", ")}.` : "";
    const op: Record<string, unknown> = {
      operationId: id,
      tags: [def.tag],
      summary: def.summary,
      description: `${def.description ? def.description + "\n\n" : ""}Auth: ${AUTH_TEXT[def.auth]}.${roleText} Mock available from phase ${def.phase}.`,
      security: SECURITY[def.auth],
      ...(params.length ? { parameters: params } : {}),
      responses: {
        [String(def.status ?? 200)]: {
          description: "Success",
          content: {
            "application/json": {
              schema: { $ref: uri(idOf(def.response)!) },
              ...(ex?.response !== undefined ? { example: ex.response } : {}),
            },
          },
        },
        ...Object.fromEntries(
          [...byStatus.entries()]
            .sort(([a], [b]) => a - b)
            .map(([st, codes]) => [
              String(st),
              { description: codes.join(", "), content: { "application/json": { schema: { $ref: uri("ApiError") } } } },
            ]),
        ),
      },
    };
    if (def.body) {
      op.requestBody = {
        required: true,
        content: def.multipart
          ? {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["file"],
                  properties: { file: { type: "string", format: "binary" } },
                },
              },
            }
          : {
              "application/json": {
                schema: { $ref: uri(idOf(def.body)!) },
                ...(ex?.request !== undefined ? { example: ex.request } : {}),
              },
            },
      };
    }
    const oapiPath = def.path;
    paths[oapiPath] ??= {};
    paths[oapiPath][def.method.toLowerCase()] = op;
  }
  const TAG_TEXT: Record<string, string> = {
    Auth: "Admin sign in. Kept in one frontend module so it can move to MCCIA App Hub SSO later.",
    "Admin users": "MCCIA team accounts (super_admin only).",
    Dashboard: "Admin home page data.",
    Companies: "Client companies whose employees attend programs.",
    Trainers: "External trainers.",
    Programs: "One CBP training for a company.",
    Participants: "Enrolment, personalised links and registration portal sync.",
    Decks: "Slide decks and templates.",
    Slides: "Slides inside a deck (deck editor).",
    Media: "Image uploads.",
    Sessions: "One run of a deck inside a program.",
    "Live control": "Presenter controls and live results.",
    "Q&A": "Moderation of Q&A questions and open ended answers.",
    Reports: "Session, program, trainer and company reports. Admin only, full identity.",
    Participant: "Phone endpoints, authenticated by X-Participant-Token.",
    "Event feedback":
      "The numbered feedback form of an MCCIA event, for the emailed links of the Development Team integration (docs/DEVTEAM-INTEGRATION.md). The Development Team's own two APIs are described there, not here.",
  };
  const tags = [...new Set(entries.map(([, d]) => d.tag))].map((name) => ({
    name,
    description: TAG_TEXT[name] ?? name,
  }));
  const openapi = {
    openapi: "3.1.0",
    info: {
      title: "MCCIA Feed-O-Meter API",
      version: "1.0.0-phase1",
      description:
        "Backend contract for MCCIA Feed-O-Meter. GENERATED from src/lib/contract/endpoints.ts by `npm run docs`; do not edit by hand. " +
        "All timestamps are ISO 8601 UTC. All ids are UUIDs. Every error uses the ApiError shape.",
    },
    servers: [
      { url: "https://api.example.org/v1", description: "Real backend (set NEXT_PUBLIC_API_BASE_URL)" },
      { url: "http://localhost:3000/api/mock", description: "Mock backend (local testing)" },
    ],
    tags,
    paths,
    components: {
      securitySchemes: {
        AdminBearer: { type: "http", scheme: "bearer", description: "Token from POST /auth/login" },
        ParticipantToken: {
          type: "apiKey",
          in: "header",
          name: "X-Participant-Token",
          description: "Personal link token or join-code token. Never in a query string.",
        },
        TrainerToken: {
          type: "apiKey",
          in: "header",
          name: "X-Trainer-Token",
          description: "The trainer's read-only link token. Never in a query string.",
        },
        PortalKey: {
          type: "apiKey",
          in: "header",
          name: "X-Api-Key",
          description: "Shared secret for the registration portal",
        },
      },
      schemas: components,
    },
  };
  fs.mkdirSync(DOCS, { recursive: true });
  fs.writeFileSync(
    path.join(DOCS, "openapi.yaml"),
    "# GENERATED by `npm run docs` from src/lib/contract/endpoints.ts. Do not edit by hand.\n" +
      YAML.stringify(openapi, { aliasDuplicateObjects: false, lineWidth: 0 }),
  );

  // ---------- 4. API-CONTRACT.md ----------
  function buildOrder(): string {
    const out: string[] = [
      "## Build order",
      "",
      `All ${entries.length} endpoints are specified below, but you do not need them all at once. Build them in this order; each group works on its own, and the frontend can be pointed at your API after group 1.`,
      "",
    ];
    for (const [key, g] of Object.entries(BUILD_GROUPS) as [
      keyof typeof BUILD_GROUPS,
      (typeof BUILD_GROUPS)[keyof typeof BUILD_GROUPS],
    ][]) {
      const list = entries.filter(([, d]) => d.group === key);
      out.push(
        `### ${g.title} (${list.length} endpoints)`,
        "",
        g.text,
        "",
        "| Method | Path | operationId | Summary |",
        "|---|---|---|---|",
      );
      for (const [id, d] of list)
        out.push(
          `| ${d.method} | \`${d.path}\` | [\`${id}\`](#${(d.method + " " + d.path)
            .toLowerCase()
            .replace(/[^a-z0-9 -]/g, "")
            .replace(/ /g, "-")}) | ${d.summary} |`,
        );
      out.push("");
    }
    return out.join("\n");
  }
  const md: string[] = [];
  const json = (v: unknown) => "```json\n" + JSON.stringify(v, null, 2) + "\n```";
  md.push(`# MCCIA Feed-O-Meter: API contract

> **Generated** from \`src/lib/contract/endpoints.ts\` and the Zod schemas by \`npm run docs\`. Do not edit by hand.
> Machine-readable version: [openapi.yaml](openapi.yaml) (OpenAPI 3.1). Rules the backend must enforce: [BACKEND-RULES.md](BACKEND-RULES.md).
> The frontend validates every response against these schemas, so a response that does not match will show an error in the app.

${buildOrder()}

## Conventions

- **Base URL**: everything below is relative to \`NEXT_PUBLIC_API_BASE_URL\` (for example \`https://api.example.org/v1\`). The mock uses \`/api/mock\`.
- **JSON** in and out (\`Content-Type: application/json\`), except \`POST /media\` (multipart).
- **Ids** are UUIDs. **Timestamps** are ISO 8601 in UTC (\`2026-12-12T09:30:00.000Z\`). **Dates** (program start/end) are \`YYYY-MM-DD\` in IST.
- **Nullable vs optional**: response fields are always present; "nullable" means the value can be \`null\`. In PATCH bodies, omitted fields are left unchanged.
- **Lists** that can grow large are paginated: \`?page=1&page_size=50\` → \`{ items, total, page, page_size }\`.
- **CORS**: allow the frontend origin(s), the \`Authorization\`, \`X-Participant-Token\`, \`X-Trainer-Token\` and \`Content-Type\` headers.

## Authentication

| Kind | Header | Used by |
|---|---|---|
| Admin | \`Authorization: Bearer <token>\` from \`POST /auth/login\` | Admin screens, presenter |
| Participant | \`X-Participant-Token: <token>\` | Phones. Token from the WhatsApp link (\`/p/{token}\`) or from \`POST /join\`. **Never** in a query string. |
| Trainer link | \`X-Trainer-Token: <token>\` | The trainer's read-only page (\`/t/{token}\`). Not a login: it opens that trainer's combined scores only. **Never** in a query string. |
| Registration portal | \`X-Api-Key: <portal key>\` (an admin Bearer token also works) | Portal server: participant sync and link list |
| Public | none | \`POST /auth/login\`, \`POST /join\` |

Admin roles: \`super_admin\` (everything, including admin users), \`admin\` (everything except admin users and deleting programs), \`presenter\` (read, run sessions, see live results). Each endpoint lists the roles allowed.

## Errors

Every error has this shape and an HTTP status that matches the code:

${json({ error: { code: "SESSION_CLOSED", message: "This session has ended.", details: {} } })}

\`message\` is shown to users as is, so keep it plain. \`details.fields\` is present for \`VALIDATION_ERROR\` (one entry per invalid field, \`path\` like \`trainers.0.trainer_id\`); \`details.retry_after_sec\` for \`RATE_LIMITED\`.

| Code | HTTP | Default message |
|---|---|---|
${Object.entries(ERROR_CODES)
  .map(([c, v]) => `| \`${c}\` | ${v.status} | ${v.message} |`)
  .join("\n")}

Every admin endpoint can also return \`UNAUTHORIZED\` and \`FORBIDDEN\`; every participant endpoint the \`TOKEN_*\` codes and \`RATE_LIMITED\`; every endpoint with a body or query \`VALIDATION_ERROR\`; and every endpoint \`INTERNAL_ERROR\`. These are not repeated below.

## Endpoints
`);
  const byTag = new Map<string, [string, EndpointDef][]>();
  for (const e of entries) byTag.set(e[1].tag, [...(byTag.get(e[1].tag) ?? []), e]);
  md.push("| Method | Path | Auth | Summary |\n|---|---|---|---|");
  for (const [, list] of byTag)
    for (const [, def] of list)
      md.push(
        `| ${def.method} | \`${def.path}\` | ${def.auth}${def.roles ? ` (${def.roles.join(", ")})` : ""} | ${def.summary} |`,
      );
  for (const [tag, list] of byTag) {
    md.push(`\n### ${tag}\n`);
    for (const [id, def] of list) {
      md.push(`#### \`${def.method} ${def.path}\`\n`);
      md.push(`${def.summary.replace(/\.$/, "")}.${def.description ? " " + def.description : ""}\n`);
      md.push(
        `- **Auth**: ${AUTH_TEXT[def.auth]}${def.roles ? `. Roles: ${def.roles.map((r) => `\`${r}\``).join(", ")}` : ""}`,
      );
      md.push(`- **operationId**: \`${id}\` · mock from phase ${def.phase}`);
      if (def.query) {
        const qs = components[idOf(def.query)!] as { properties?: Record<string, { description?: string }> };
        md.push(
          `- **Query**: ${Object.entries(qs.properties ?? {})
            .map(([k, v]) => `\`${k}\`${v.description ? ` (${v.description})` : ""}`)
            .join(", ")}`,
        );
      }
      if (def.body)
        md.push(
          `- **Body**: [\`${idOf(def.body)}\`](#${idOf(def.body)!.toLowerCase()})${def.multipart ? " as multipart/form-data" : ""}`,
        );
      md.push(
        `- **Response ${def.status ?? 200}**: [\`${idOf(def.response)}\`](#${idOf(def.response)!.toLowerCase()})`,
      );
      if (def.errors.length) md.push(`- **Errors**: ${def.errors.map((c) => `\`${c}\``).join(", ")}`);
      const ex = examples[id];
      if (ex?.request !== undefined) md.push(`\nRequest example:\n\n${json(ex.request)}`);
      if (ex?.response !== undefined)
        md.push(`\nResponse example${ex.trimmed ? " (long arrays shortened)" : ""}:\n\n${json(ex.response)}`);
      md.push("");
    }
  }

  // schema reference
  md.push(
    `\n## Schemas\n\nField tables for every schema. "req" = always present in responses / required in requests. Full JSON Schema in [openapi.yaml](openapi.yaml).\n`,
  );
  const typeOf = (s: Record<string, unknown> | undefined): string => {
    if (!s) return "any";
    if (s.$ref) return `[${String(s.$ref).split("/").pop()}](#${String(s.$ref).split("/").pop()!.toLowerCase()})`;
    if (s.anyOf) return (s.anyOf as Record<string, unknown>[]).map(typeOf).join(" \\| ");
    if (s.oneOf) return (s.oneOf as Record<string, unknown>[]).map(typeOf).join(" \\| ");
    if (s.enum) return (s.enum as unknown[]).map((x) => `\`${x}\``).join(" \\| ");
    if (s.const !== undefined) return `\`${JSON.stringify(s.const)}\``;
    if (s.type === "array") return `${typeOf(s.items as Record<string, unknown>)}[]`;
    if (s.type === "object" && s.additionalProperties && typeof s.additionalProperties === "object")
      return `map of ${typeOf(s.additionalProperties as Record<string, unknown>)}`;
    if (s.type === "object" && s.properties) return "object";
    const t = Array.isArray(s.type) ? s.type.join(" \\| ") : String(s.type ?? "any");
    return s.format ? `${t} (${s.format})` : t;
  };
  for (const id of Object.keys(components).sort()) {
    const sch = components[id] as Record<string, unknown>;
    md.push(`### ${id}\n`);
    if (sch.description) md.push(`${sch.description}\n`);
    if (sch.properties) {
      const req = new Set((sch.required as string[]) ?? []);
      md.push("| Field | Type | Req | Notes |\n|---|---|---|---|");
      for (const [k, v] of Object.entries(sch.properties as Record<string, Record<string, unknown>>)) {
        md.push(
          `| \`${k}\` | ${typeOf(v)} | ${req.has(k) ? "yes" : ""} | ${String(v.description ?? "").replace(/\|/g, "\\|")} |`,
        );
      }
    } else md.push(`Type: ${typeOf(sch)}`);
    md.push("");
  }
  fs.writeFileSync(path.join(DOCS, "API-CONTRACT.md"), md.join("\n") + "\n");

  // ---------- 4b. db/seed-templates.sql (the three templates, so group 1 needs no deck editor) ----------
  {
    const q = (v: unknown): string => {
      if (v === null || v === undefined) return "NULL";
      if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
      if (typeof v === "number") return String(v);
      return `'${String(v).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
    };
    const dt = (iso: string) => q(iso.replace("T", " ").replace("Z", ""));
    const json = (v: unknown) => `CAST(${q(JSON.stringify(v))} AS JSON)`;
    const lines: string[] = [
      "-- GENERATED by `npm run docs` from src/mock/seed.ts. Do not edit by hand.",
      "-- The three starting templates: Standard CBP Trainer Feedback, the Effective Communication quiz and the Pune Expo visitor feedback form.",
      "-- Load after db/schema.sql:   mysql -u <user> -p <database> < db/seed-templates.sql",
      "-- Safe to run once on an empty database. Ids are fixed so they match the API examples.",
      "SET NAMES utf8mb4;",
      "SET time_zone = '+00:00';",
      "START TRANSACTION;",
    ];
    for (const deck of d.decks.filter((x) => x.is_template)) {
      lines.push("", `-- ${deck.title}`);
      lines.push(
        `INSERT INTO decks (id, title, description, is_template, template_category, default_pace_mode, source_deck_id, theme, created_by, created_at, updated_at) VALUES (${q(deck.id)}, ${q(deck.title)}, ${q(deck.description)}, TRUE, ${q(deck.template_category)}, ${q(deck.default_pace_mode)}, NULL, ${json(deck.theme)}, NULL, ${dt(deck.created_at)}, ${dt(deck.updated_at)});`,
      );
      for (const sl of d.slides.filter((x) => x.deck_id === deck.id).sort((a, b) => a.position - b.position)) {
        lines.push(
          `INSERT INTO slides (id, deck_id, position, type, title, description, image_url, layout, settings, speaker_notes, time_limit_sec, created_at, updated_at) VALUES (${q(sl.id)}, ${q(deck.id)}, ${sl.position}, ${q(sl.type)}, ${q(sl.title)}, ${q(sl.description)}, NULL, ${q(sl.layout)}, ${json(sl.settings)}, ${q(sl.speaker_notes)}, ${q(sl.time_limit_sec)}, ${dt(sl.created_at)}, ${dt(sl.updated_at)});`,
        );
        for (const o of d.slide_options.filter((x) => x.slide_id === sl.id).sort((a, b) => a.position - b.position)) {
          lines.push(
            `INSERT INTO slide_options (id, slide_id, position, label, image_url, is_correct, kind, meta) VALUES (${q(o.id)}, ${q(sl.id)}, ${o.position}, ${q(o.label)}, NULL, ${q(o.is_correct)}, ${q(o.kind)}, ${json(o.meta)});`,
          );
        }
      }
    }
    lines.push("", "COMMIT;", "");
    fs.writeFileSync(path.join(ROOT, "db", "seed-templates.sql"), lines.join("\n"));
  }

  // ---------- 5. slide settings + answers section in DATABASE-SCHEMA.md ----------
  const dbDoc = path.join(DOCS, "DATABASE-SCHEMA.md");
  if (fs.existsSync(dbDoc)) {
    const { SETTINGS_SCHEMAS, ANSWER_SCHEMAS } = S;
    const { slideDefaults, SLIDE_TYPE_LABELS } = await import("../src/lib/slides/defaults");
    const gen: string[] = [];
    gen.push(
      "| Slide type (`slides.type`) | Label | Default `slides.settings` | `responses.answer` shape |\n|---|---|---|---|",
    );
    for (const t of S.SLIDE_TYPES) {
      const settings = JSON.stringify(SETTINGS_SCHEMAS[t].parse({}));
      const ans = (ANSWER_SCHEMAS as Record<string, unknown>)[t]
        ? `\`${JSON.stringify(answerShape(t))}\``
        : t === "qna"
          ? "uses `qna_questions`"
          : "no answers";
      gen.push(`| \`${t}\` | ${SLIDE_TYPE_LABELS[t]} | \`${settings}\` | ${ans} |`);
    }
    gen.push("\nOption kinds used per type (`slide_options.kind`):\n");
    for (const t of S.SLIDE_TYPES) {
      const kinds = [...new Set(slideDefaults(t).options.map((o) => o.kind))];
      if (kinds.length) gen.push(`- \`${t}\`: ${kinds.map((k) => `\`${k}\``).join(", ")}`);
    }
    gen.push("\nSettings field meanings:\n");
    for (const t of S.SLIDE_TYPES) {
      const js = z.toJSONSchema(SETTINGS_SCHEMAS[t], { io: "input" }) as {
        properties?: Record<string, { description?: string }>;
      };
      const described = Object.entries(js.properties ?? {}).filter(([, v]) => v.description);
      if (described.length)
        gen.push(`- \`${t}\`: ${described.map(([k, v]) => `\`${k}\` ${v.description}`).join("; ")}`);
    }
    const doc = fs.readFileSync(dbDoc, "utf8");
    const start = "<!-- GENERATED:slide-json START -->";
    const end = "<!-- GENERATED:slide-json END -->";
    if (doc.includes(start) && doc.includes(end)) {
      const next =
        doc.slice(0, doc.indexOf(start) + start.length) +
        "\n<!-- generated by `npm run docs` from src/lib/schemas/slides.ts; do not edit by hand -->\n\n" +
        gen.join("\n") +
        "\n\n" +
        doc.slice(doc.indexOf(end));
      fs.writeFileSync(dbDoc, next);
    }
  }

  console.log(
    `docs: ${entries.length} endpoints, ${Object.keys(components).length} schemas, ${Object.keys(examples).length} with examples`,
  );
}

function answerShape(t: string): unknown {
  switch (t) {
    case "multiple_choice":
    case "quiz_select":
      return { option_ids: ["<option_id>"] };
    case "word_cloud":
      return { words: ["..."] };
    case "open_ended":
    case "quiz_type_answer":
      return { text: "..." };
    case "scales":
      return { ratings: { "<statement_option_id>": 4 } };
    case "ranking":
      return { order: ["<option_id>", "..."] };
    case "hundred_points":
      return { points: { "<option_id>": 40 } };
    case "grid_2x2":
      return { positions: { "<option_id>": { x: 7, y: 3 } } };
    case "guess_number":
      return { value: 42 };
    case "quick_form":
      return { fields: { "<field_option_id>": "value" } };
  }
  return null;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
