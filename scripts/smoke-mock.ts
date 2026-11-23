/**
 * Smoke test for the mock backend. Start the dev server first (npm run dev), then:
 *   npm run smoke                 (uses http://localhost:3000)
 *   npm run smoke -- http://localhost:3100
 * Works the same in PowerShell and on Mac. Resets the seed data at the start.
 */
const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "") + "/api/mock";
let failures = 0;
let passes = 0;

function check(name: string, ok: boolean, extra?: unknown) {
  if (ok) {
    passes++;
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.log(`  FAIL ${name}`, extra ?? "");
  }
}

async function req(
  method: string,
  path: string,
  opts: { body?: unknown; admin?: string; participant?: string; apiKey?: string; ip?: string } = {},
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.admin) headers.Authorization = `Bearer ${opts.admin}`;
  if (opts.participant) headers["X-Participant-Token"] = opts.participant;
  if (opts.apiKey) headers["X-Api-Key"] = opts.apiKey;
  if (opts.ip) headers["X-Forwarded-For"] = opts.ip;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const json = (await res.json().catch(() => null)) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  return { status: res.status, json };
}

async function main() {
  console.log(`Mock smoke test against ${BASE}\n`);
  await req("POST", "/_dev/reset");
  const info = (await req("GET", "/_dev/info")).json;

  console.log("Auth");
  const bad = await req("POST", "/auth/login", { body: { email: "admin@mccia.test", password: "wrong" } });
  check(
    "wrong password → 401 INVALID_CREDENTIALS",
    bad.status === 401 && bad.json.error.code === "INVALID_CREDENTIALS",
  );
  const val = await req("POST", "/auth/login", { body: { email: "not-an-email" } });
  check(
    "bad body → 400 VALIDATION_ERROR with fields",
    val.status === 400 && val.json.error.code === "VALIDATION_ERROR" && val.json.error.details.fields.length > 0,
  );
  const login = await req("POST", "/auth/login", { body: { email: "admin@mccia.test", password: "pulse-admin-1" } });
  check("login → token", login.status === 200 && typeof login.json.token === "string");
  const A = login.json.token as string;
  check("GET /auth/me", (await req("GET", "/auth/me", { admin: A })).json.email === "admin@mccia.test");
  check("no token → 401 UNAUTHORIZED", (await req("GET", "/auth/me")).json.error.code === "UNAUTHORIZED");
  const pres = (
    await req("POST", "/auth/login", { body: { email: "presenter@mccia.test", password: "pulse-present-1" } })
  ).json.token;
  check(
    "presenter cannot create company → 403",
    (await req("POST", "/companies", { admin: pres, body: { name: "X" } })).status === 403,
  );

  console.log("Dashboard, companies, trainers");
  const dash = await req("GET", "/dashboard", { admin: A });
  check(
    "dashboard has stats",
    dash.status === 200 && dash.json.average_trainer_rating > 3 && dash.json.upcoming_sessions.length === 2,
    dash.json,
  );
  const companies = await req("GET", "/companies", { admin: A });
  check("2 seeded companies", companies.json.total === 2);
  const created = await req("POST", "/companies", { admin: A, body: { name: "Test Co", city: "Nashik" } });
  check("create company → 201", created.status === 201 && created.json.program_count === 0);
  check(
    "duplicate name → 409",
    (await req("POST", "/companies", { admin: A, body: { name: "test co" } })).status === 409,
  );
  check(
    "update company",
    (await req("PATCH", `/companies/${created.json.id}`, { admin: A, body: { industry: "IT" } })).json.industry ===
      "IT",
  );
  check("delete company", (await req("DELETE", `/companies/${created.json.id}`, { admin: A })).json.ok === true);
  const abc = companies.json.items.find((c: { name: string }) => c.name === "ABC Pvt Ltd");
  check(
    "cannot delete company with programs → 409",
    (await req("DELETE", `/companies/${abc.id}`, { admin: A })).status === 409,
  );
  const trainers = await req("GET", "/trainers", { admin: A });
  check(
    "3 trainers, ratings computed",
    trainers.json.total === 3 &&
      trainers.json.items.some((t: { average_rating: number | null }) => t.average_rating !== null),
  );

  console.log("Programs and participants");
  const programs = await req("GET", "/programs", { admin: A });
  check("2 programs", programs.json.total === 2);
  const p1 = programs.json.items.find((p: { title: string }) => p.title === "Effective Communication");
  check("program 1 has 30 participants", p1.participant_count === 30);
  check("filter by company", (await req("GET", `/programs?company_id=${abc.id}`, { admin: A })).json.total === 1);
  const badDates = await req("POST", "/programs", {
    admin: A,
    body: { title: "X", company_id: abc.id, start_date: "2026-12-10", end_date: "2026-12-01" },
  });
  check("end before start → 400", badDates.status === 400);
  const parts = await req("GET", `/programs/${p1.id}/participants`, { admin: A });
  check("participants list with links", parts.json.total === 30 && parts.json.items[0].link_url.includes("/p/"));
  check(
    "not-you report shows",
    parts.json.items.some((x: { wrong_person_reported_at: string | null }) => x.wrong_person_reported_at),
  );

  console.log("Registration portal (X-Api-Key)");
  check(
    "links without key → 401",
    (await req("GET", `/programs/${p1.id}/links`)).json.error.code === "PORTAL_KEY_INVALID",
  );
  const links = await req("GET", `/programs/${p1.id}/links`, { apiKey: info.portal_api_key });
  check("links with key → 30", links.json.items.length === 30);
  const byExt = await req("GET", `/external-programs/${p1.external_program_id}`, { apiKey: info.portal_api_key });
  check("find program by portal id", byExt.json.id === p1.id);
  const existing = parts.json.items[0];
  const sync = await req("POST", `/programs/${p1.id}/participants/sync`, {
    apiKey: info.portal_api_key,
    body: {
      participants: [
        {
          registration_id: existing.external_registration_id,
          full_name: existing.participant.full_name,
          mobile: `+91 ${existing.participant.mobile.slice(0, 5)}-${existing.participant.mobile.slice(5)}`,
          department: "Changed Dept",
        },
        { registration_id: "REG-118-031", full_name: "Neha Joshi", mobile: "098220 11223", email: "neha@abc-pvt.test" },
        { registration_id: "REG-118-032", full_name: "Bad Mobile", mobile: "12345" },
      ],
    },
  });
  check(
    "sync: 1 updated, 1 created, 1 error",
    sync.json.updated === 1 && sync.json.created === 1 && sync.json.errors.length === 1,
    sync.json,
  );
  const after = await req("GET", `/programs/${p1.id}/participants?q=Neha Joshi`, { admin: A });
  check(
    "synced mobile stored clean",
    after.json.items[0]?.participant.mobile === "9822011223",
    after.json.items[0]?.participant.mobile,
  );

  console.log("Participant token");
  const tokenA = links.json.items[0].link_url.split("/p/")[1];
  const me = await req("GET", "/me", { participant: tokenA });
  check(
    "GET /me works with token",
    me.status === 200 &&
      me.json.program.title === "Effective Communication" &&
      me.json.token_source === "whatsapp_link",
  );
  check(
    "first_opened_at recorded",
    (await req("GET", `/programs/${p1.id}/participants`, { admin: A })).json.items.some(
      (x: { link_status: string }) => x.link_status === "opened",
    ),
  );
  check(
    "invalid token → TOKEN_INVALID",
    (await req("GET", "/me", { participant: "nope" })).json.error.code === "TOKEN_INVALID",
  );
  check("missing token → TOKEN_MISSING", (await req("GET", "/me")).json.error.code === "TOKEN_MISSING");
  const pid = links.json.items[0].program_participant_id;
  const personId = parts.json.items.find((x: { id: string }) => x.id === pid).participant.id;
  const regen = await req("POST", `/programs/${p1.id}/participants/${personId}/regenerate-token`, { admin: A });
  check("regenerate → new link", regen.status === 200 && !regen.json.link.link_url.includes(tokenA));
  check(
    "old token → TOKEN_REVOKED",
    (await req("GET", "/me", { participant: tokenA })).json.error.code === "TOKEN_REVOKED",
  );
  const tokenB = regen.json.link.link_url.split("/p/")[1];
  check(
    "report wrong person",
    (await req("POST", "/me/report-wrong-person", { participant: tokenB, body: { note: "smoke" } })).json.ok === true,
  );

  console.log("Join code");
  const quiz = info.programs[0].sessions.find((s: { title: string }) => s.title === "Final Quiz");
  const feedback = info.programs[0].sessions.find((s: { title: string }) => s.title === "Day 1 Feedback");
  const someone = parts.json.items[3].participant;
  check(
    "wrong code → JOIN_CODE_INVALID",
    (await req("POST", "/join", { ip: "10.0.0.1", body: { join_code: "000000", mobile: someone.mobile, name: "X Y" } }))
      .json.error.code === "JOIN_CODE_INVALID",
  );
  check(
    "bad mobile → MOBILE_INVALID",
    (await req("POST", "/join", { ip: "10.0.0.1", body: { join_code: quiz.join_code, mobile: "12345", name: "X Y" } }))
      .json.error.code === "MOBILE_INVALID",
  );
  const joined = await req("POST", "/join", {
    ip: "10.0.0.2",
    body: { join_code: feedback.join_code, mobile: `0${someone.mobile}`, name: someone.full_name },
  });
  check(
    "registered mobile (with leading 0) maps to the right person",
    joined.status === 200 && someone.full_name.startsWith(joined.json.first_name) && joined.json.is_walkin === false,
    joined.json,
  );
  const jme = await req("GET", "/me", { participant: joined.json.token });
  check(
    "join-code token is NOT the WhatsApp token and is flagged",
    jme.json.participant.id === someone.id && jme.json.token_source === "join_code",
  );
  check(
    "join_code_used_at set for admin",
    (await req("GET", `/programs/${p1.id}/participants?q=${encodeURIComponent(someone.full_name)}`, { admin: A })).json
      .items[0].join_code_used_at !== null,
  );
  check(
    "unknown mobile, walk-ins off → MOBILE_NOT_REGISTERED",
    (
      await req("POST", "/join", {
        ip: "10.0.0.3",
        body: { join_code: feedback.join_code, mobile: "7000000001", name: "Walk In" },
      })
    ).json.error.code === "MOBILE_NOT_REGISTERED",
  );
  const walk = await req("POST", "/join", {
    ip: "10.0.0.3",
    body: { join_code: quiz.join_code, mobile: "+91 70000 00001", name: "Walk In" },
  });
  check("unknown mobile, walk-ins on → walk-in", walk.status === 200 && walk.json.is_walkin === true);
  let limited = false;
  for (let i = 0; i < 12; i++) {
    const r = await req("POST", "/join", {
      ip: "10.9.9.9",
      body: { join_code: "111111", mobile: "9000000000", name: "Spam Bot" },
    });
    if (r.status === 429) limited = r.json.error.details?.retry_after_sec > 0;
  }
  check("join is rate limited → 429 with retry_after_sec", limited);

  console.log("Walk-in review (shared mobile)");
  const p2r = programs.json.items.find((p: { status: string }) => p.status === "completed");
  const p2parts = (await req("GET", `/programs/${p2r.id}/participants`, { admin: A })).json.items;
  const flagged = p2parts.find((x: { needs_review: boolean }) => x.needs_review);
  check("seeded walk-in flagged needs_review (shared mobile)", flagged?.review_reason === "shared_mobile_unclear");
  const sameNumber = p2parts.filter(
    (x: { participant: { mobile: string; id: string }; enrolment_source: string }) =>
      x.participant.mobile === flagged.participant.mobile && x.enrolment_source === "registration",
  );
  check("two registered people share that number", sameNumber.length === 2);
  const target = sameNumber[1].participant.id;
  check(
    "presenter cannot link walk-ins → 403",
    (
      await req("POST", `/programs/${p2r.id}/participants/${flagged.participant.id}/link`, {
        admin: pres,
        body: { registered_participant_id: target },
      })
    ).status === 403,
  );
  const linked = await req("POST", `/programs/${p2r.id}/participants/${flagged.participant.id}/link`, {
    admin: A,
    body: { registered_participant_id: target },
  });
  check(
    "link walk-in moves answers",
    linked.status === 200 && linked.json.moved_responses > 0 && linked.json.participant.participant.id === target,
    linked.json,
  );
  const again = await req("POST", `/programs/${p2r.id}/participants/${flagged.participant.id}/link`, {
    admin: A,
    body: { registered_participant_id: target },
  });
  check("linking twice → 409", again.status === 409);
  const after2 = (await req("GET", `/programs/${p2r.id}/participants`, { admin: A })).json.items;
  check(
    "walk-in shows as linked",
    after2.some(
      (x: { participant: { id: string }; linked_into_participant_id: string | null }) =>
        x.participant.id === flagged.participant.id && x.linked_into_participant_id === target,
    ),
  );

  const tpls = await req("GET", "/decks?template=true", { admin: A });
  check("2 templates", tpls.json.items.length === 2);
  const fbTpl = await req(
    "GET",
    `/decks/${tpls.json.items.find((d: { template_category: string }) => d.template_category === "feedback").id}`,
    { admin: A },
  );
  check(
    "feedback template has 6 slides, 7 statements",
    fbTpl.json.slides.length === 6 && fbTpl.json.slides[0].options.length === 7,
  );
  const p2 = programs.json.items.find((p: { status: string }) => p.status === "completed");
  const sess = await req("GET", `/programs/${p2.id}/sessions`, { admin: A });
  check(
    "program 2 has 2 closed sessions",
    sess.json.items.length === 2 && sess.json.items.every((s: { status: string }) => s.status === "closed"),
  );
  const notYet = await req("GET", `/sessions/${sess.json.items[0].id}/report`, { admin: A });
  check(
    "later-phase endpoint → 501 NOT_IMPLEMENTED",
    notYet.status === 501 && notYet.json.error.code === "NOT_IMPLEMENTED",
  );
  check("unknown path → 404", (await req("GET", "/nope", { admin: A })).status === 404);

  await req("POST", "/_dev/reset");
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
