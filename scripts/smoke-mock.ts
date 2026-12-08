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
  opts: { body?: unknown; admin?: string; participant?: string; trainer?: string; apiKey?: string; ip?: string } = {},
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.admin) headers.Authorization = `Bearer ${opts.admin}`;
  if (opts.participant) headers["X-Participant-Token"] = opts.participant;
  if (opts.trainer) headers["X-Trainer-Token"] = opts.trainer;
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
    "feedback template has 5 questions, one per screen (one statement each on the rating questions)",
    fbTpl.json.slides.length === 5 &&
      fbTpl.json.slides[0].options.length === 1 &&
      fbTpl.json.slides[1].options.length === 1,
  );
  const p2 = programs.json.items.find((p: { status: string }) => p.status === "completed");
  const sess = await req("GET", `/programs/${p2.id}/sessions`, { admin: A });
  check(
    "program 2 has 2 closed sessions",
    sess.json.items.length === 2 && sess.json.items.every((s: { status: string }) => s.status === "closed"),
  );
  const report = await req("GET", `/sessions/${sess.json.items[0].id}/report`, { admin: A });
  check("no endpoint answers 501 NOT_IMPLEMENTED any more (the session report works)", report.status === 200);
  check("unknown path → 404", (await req("GET", "/nope", { admin: A })).status === 404);

  console.log("Phase 2: decks, slides, sessions, media, team");
  const tpl = await req("POST", "/decks", {
    admin: A,
    body: { title: "Smoke template", is_template: true, template_category: "feedback", default_pace_mode: "audience" },
  });
  check("create template", tpl.status === 201 && tpl.json.slides.length === 0);
  const T = tpl.json.id as string;
  const types = [
    "multiple_choice",
    "word_cloud",
    "open_ended",
    "scales",
    "ranking",
    "qna",
    "hundred_points",
    "grid_2x2",
    "guess_number",
    "quick_form",
    "quiz_select",
    "quiz_type_answer",
    "leaderboard",
    "heading",
    "paragraph",
    "bullets",
    "image",
    "video",
    "big_number",
    "quote",
  ];
  let allOk = true;
  for (const type of types) {
    const r = await req("POST", `/decks/${T}/slides`, { admin: A, body: { type } });
    if (r.status !== 201 || r.json.type !== type) allOk = false;
  }
  check("add one slide of each of the 20 editor types", allOk);
  const deckNow = (await req("GET", `/decks/${T}`, { admin: A })).json;
  const quizSlide = deckNow.slides.find((x: { type: string }) => x.type === "quiz_select");
  check(
    "quiz slide gets 4 coloured answers and a 20 s timer",
    quizSlide.options.length === 4 && quizSlide.time_limit_sec === 20 && quizSlide.options[0].meta.shape === "triangle",
  );
  const noCorrect = await req("PATCH", `/slides/${quizSlide.id}`, {
    admin: A,
    body: {
      options: quizSlide.options.map((o: { id: string; label: string }) => ({
        id: o.id,
        label: o.label,
        is_correct: false,
      })),
    },
  });
  check(
    "quiz without a correct answer → 400",
    noCorrect.status === 400 && noCorrect.json.error.details.fields[0].path === "options",
  );
  const tooMany = await req("PATCH", `/slides/${quizSlide.id}`, {
    admin: A,
    body: { options: Array.from({ length: 7 }, (_, i) => ({ label: `A${i}`, is_correct: i === 0 })) },
  });
  check("quiz with 7 answers → 400", tooMany.status === 400);
  const mc = deckNow.slides.find((x: { type: string }) => x.type === "multiple_choice");
  const edited = await req("PATCH", `/slides/${mc.id}`, {
    admin: A,
    body: {
      title: "Which session was most useful?",
      settings: { multi_select: true, chart_type: "donut" },
      options: [{ id: mc.options[0].id, label: "Morning" }, { label: "Afternoon" }],
    },
  });
  check(
    "edit multiple choice (title, settings, options)",
    edited.status === 200 &&
      edited.json.options.length === 2 &&
      edited.json.options[0].id === mc.options[0].id &&
      edited.json.settings.chart_type === "donut",
  );
  const badSetting = await req("PATCH", `/slides/${mc.id}`, { admin: A, body: { settings: { chart_type: "radar" } } });
  check(
    "invalid setting → 400 with field path",
    badSetting.status === 400 && badSetting.json.error.details.fields[0].path.startsWith("settings."),
  );
  const converted = await req("PATCH", `/slides/${mc.id}`, { admin: A, body: { type: "ranking" } });
  check(
    "change type keeps title and options",
    converted.json.type === "ranking" &&
      converted.json.title === "Which session was most useful?" &&
      converted.json.options.map((o: { label: string }) => o.label).join() === "Morning,Afternoon",
  );
  const ids = deckNow.slides.map((x: { id: string }) => x.id);
  const reordered = await req("PUT", `/decks/${T}/slides/order`, { admin: A, body: { slide_ids: [...ids].reverse() } });
  check("reorder slides", reordered.json.slides[0].id === ids[ids.length - 1]);
  check(
    "reorder with a missing id → 400",
    (await req("PUT", `/decks/${T}/slides/order`, { admin: A, body: { slide_ids: ids.slice(1) } })).status === 400,
  );
  const dup = await req("POST", `/slides/${quizSlide.id}/duplicate`, { admin: A });
  check("duplicate slide", dup.status === 201 && dup.json.options.length === 4 && dup.json.id !== quizSlide.id);
  check("delete slide", (await req("DELETE", `/slides/${dup.json.id}`, { admin: A })).json.ok === true);

  const newSess = await req("POST", `/programs/${p1.id}/sessions`, {
    admin: A,
    body: {
      title: "Smoke quiz",
      template_deck_id: T,
      pace_mode: "presenter",
      allow_walkins: false,
      results_hidden: false,
    },
  });
  check(
    "create session from template",
    newSess.status === 201 && newSess.json.status === "draft" && /^\d{6}$/.test(newSess.json.join_code),
  );
  const sessDeck = (await req("GET", `/decks/${newSess.json.deck_id}`, { admin: A })).json;
  check(
    "session gets its own copy, with a join slide first",
    sessDeck.id !== T &&
      sessDeck.slides[0].type === "join_instructions" &&
      sessDeck.slides.length === deckNow.slides.length + 1,
  );
  await req("PATCH", `/slides/${deckNow.slides[0].id}`, { admin: A, body: { title: "Changed in template" } });
  const sessDeck2 = (await req("GET", `/decks/${newSess.json.deck_id}`, { admin: A })).json;
  check(
    "editing the template later does not change the session",
    !sessDeck2.slides.some((x: { title: string }) => x.title === "Changed in template"),
  );
  const badWindow = await req("PATCH", `/sessions/${newSess.json.id}`, {
    admin: A,
    body: { opens_at: "2026-12-12T10:00:00.000Z", closes_at: "2026-12-12T09:00:00.000Z" },
  });
  check(
    "close before open → 400 and nothing saved",
    badWindow.status === 400 && (await req("GET", `/sessions/${newSess.json.id}`, { admin: A })).json.opens_at === null,
  );
  const upd = await req("PATCH", `/sessions/${newSess.json.id}`, {
    admin: A,
    body: { allow_walkins: true, title: "Smoke quizSlide (final)" },
  });
  check("update session setup", upd.json.allow_walkins === true && upd.json.title === "Smoke quizSlide (final)");
  check(
    "cannot delete a deck used by a session",
    (await req("DELETE", `/decks/${newSess.json.deck_id}`, { admin: A })).json.error.code === "DECK_HAS_SESSIONS",
  );
  const copyT = await req("POST", `/decks/${T}/duplicate`, { admin: A, body: {} });
  check(
    "duplicate template",
    copyT.status === 201 && copyT.json.title.endsWith("(copy)") && copyT.json.is_template === true,
  );
  check("delete template copy", (await req("DELETE", `/decks/${copyT.json.id}`, { admin: A })).json.ok === true);

  const closedFb =
    newSess.json &&
    (await req("GET", `/programs/${p2r.id}/sessions`, { admin: A })).json.items.find(
      (x: { pace_mode: string }) => x.pace_mode === "audience",
    );
  const closedDeck = (await req("GET", `/decks/${closedFb.deck_id}`, { admin: A })).json;
  const answered = closedDeck.slides[0];
  check(
    "cannot delete a slide that has answers → 409",
    (await req("DELETE", `/slides/${answered.id}`, { admin: A })).status === 409,
  );
  check(
    "cannot change the type of a slide with answers → 409",
    (await req("PATCH", `/slides/${answered.id}`, { admin: A, body: { type: "ranking" } })).status === 409,
  );
  check(
    "wording of a slide with answers can still change",
    (await req("PATCH", `/slides/${answered.id}`, { admin: A, body: { title: "Rate today's session" } })).status ===
      200,
  );

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const fd = new FormData();
  fd.append("file", new Blob([png], { type: "image/png" }), "dot.png");
  const up = await fetch(`${BASE}/media`, { method: "POST", headers: { Authorization: `Bearer ${A}` }, body: fd });
  const upJson = (await up.json()) as { url: string; size_bytes: number };
  check("upload image", up.status === 201 && upJson.size_bytes === png.length);
  const served = await fetch(BASE.replace("/api/mock", "") + upJson.url);
  check("uploaded image is served", served.status === 200 && served.headers.get("content-type") === "image/png");
  const fd2 = new FormData();
  fd2.append("file", new Blob(["hello"], { type: "text/plain" }), "x.txt");
  const badUpload = await fetch(`${BASE}/media`, {
    method: "POST",
    headers: { Authorization: `Bearer ${A}` },
    body: fd2,
  });
  check("non-image upload → 415", badUpload.status === 415);

  const team = await req("GET", "/admin-users", { admin: A });
  check("list admin users (super admin)", team.json.items.length === 2);
  check("presenter cannot list admin users → 403", (await req("GET", "/admin-users", { admin: pres })).status === 403);
  const newUser = await req("POST", "/admin-users", {
    admin: A,
    body: { name: "New Admin", email: "new@mccia.test", role: "admin", is_active: true, password: "longenough" },
  });
  check(
    "create admin user",
    newUser.status === 201 && newUser.json.role === "admin" && !("password_hash" in newUser.json),
  );
  const meUser = (await req("GET", "/auth/me", { admin: A })).json;
  check(
    "cannot disable yourself → 409",
    (await req("PATCH", `/admin-users/${meUser.id}`, { admin: A, body: { is_active: false } })).status === 409,
  );

  {
    // phases 4 and 5 and the emailed feedback flow: their own block, so the names above are not reused
    console.log("Quiz: timer, scoring, outcome (phase 4)");
    const decks = (await req("GET", "/decks?template=true", { admin: A })).json.items as {
      id: string;
      title: string;
      template_category: string;
    }[];
    const quizTpl = decks.find((d) => d.title === "Quiz template: Effective Communication")!;
    const fbTpl = decks.find((d) => d.title === "Standard CBP Trainer Feedback")!;
    const live = (await req("GET", "/_dev/info")).json;
    const prog = live.programs.find((p: { title: string }) => p.title === "Effective Communication");
    const tok = (i: number) => (prog.sample_links[i].url as string).split("/p/")[1] as string;
    const mkSession = async (title: string, tpl: string, pace: string) =>
      (
        await req("POST", `/programs/${prog.id}/sessions`, {
          admin: A,
          body: { title, template_deck_id: tpl, pace_mode: pace, allow_walkins: false, results_hidden: false },
        })
      ).json;
    const qs = await mkSession("Smoke quiz", quizTpl.id, "presenter");
    await req("POST", `/sessions/${qs.id}/start`, { admin: A });
    const qdeck = (await req("GET", `/decks/${qs.deck_id}`, { admin: A })).json;
    const q1 = qdeck.slides.find((x: { type: string }) => x.type === "quiz_select");
    const right = q1.options.filter((o: { is_correct: boolean }) => o.is_correct).map((o: { id: string }) => o.id);
    const control = (action: string, slide_id?: string) =>
      req("POST", `/sessions/${qs.id}/control`, { admin: A, body: { action, slide_id } });
    await control("goto_slide", q1.id);
    const answerBody = (ids: string[]) => ({
      slide_id: q1.id,
      answer: { option_ids: ids },
      client_submission_id: "smoke-quiz-0001",
    });
    check(
      "answer before the timer starts → QUIZ_NOT_STARTED",
      (await req("POST", `/sessions/${qs.id}/responses`, { participant: tok(4), body: answerBody(right) })).json.error
        .code === "QUIZ_NOT_STARTED",
    );
    const started = await control("start_quiz");
    check(
      "start_quiz sets a running window",
      started.json.slide_state.quiz_status === "running" && !!started.json.slide_state.quiz_ends_at,
    );
    const sub = await req("POST", `/sessions/${qs.id}/responses`, { participant: tok(4), body: answerBody(right) });
    check(
      "correct answer accepted, receipt does not reveal correctness",
      sub.status === 200 && !JSON.stringify(sub.json).includes("is_correct"),
      sub.json,
    );
    check(
      "a quiz answer cannot be changed → ANSWER_LOCKED",
      (
        await req("POST", `/sessions/${qs.id}/responses`, {
          participant: tok(4),
          body: { ...answerBody(right), client_submission_id: "smoke-quiz-0002" },
        })
      ).json.error.code === "ANSWER_LOCKED",
    );
    const mid = await req("GET", `/sessions/${qs.id}/participant-state`, { participant: tok(4) });
    check(
      "no outcome while the timer runs",
      mid.json.quiz_outcome === null && mid.json.slide_state.quiz_status === "running",
    );
    await control("end_quiz");
    const after = await req("GET", `/sessions/${qs.id}/participant-state`, { participant: tok(4) });
    const out = after.json.quiz_outcome;
    check(
      "outcome after the timer: correct, 500 to 1000 points, rank 1",
      out && out.is_correct && out.points_awarded >= 500 && out.points_awarded <= 1000 && out.rank === 1,
      out,
    );
    const lb = await req("GET", `/sessions/${qs.id}/leaderboard`, { admin: A });
    check("leaderboard lists the player", lb.status === 200 && lb.json.entries[0].points === out.points_awarded);
    const mine = await req("GET", `/sessions/${qs.id}/my-score`, { participant: tok(4) });
    check("my-score matches", mine.json.points === out.points_awarded && mine.json.rank === 1);

    console.log("Self-paced feedback: resume and submit (phase 4)");
    const fs2 = await mkSession("Smoke feedback", fbTpl.id, "audience");
    await req("POST", `/sessions/${fs2.id}/start`, { admin: A });
    const st0 = (await req("GET", `/sessions/${fs2.id}/participant-state`, { participant: tok(5) })).json;
    check("self-paced state lists every slide for the phone", st0.slides.length >= 5 && st0.last_slide_id === null);
    const second = st0.slides[1];
    check(
      "progress saved",
      (await req("POST", `/sessions/${fs2.id}/progress`, { participant: tok(5), body: { last_slide_id: second.id } }))
        .status === 200,
    );
    check(
      "progress remembered for resume",
      (await req("GET", `/sessions/${fs2.id}/participant-state`, { participant: tok(5) })).json.last_slide_id ===
        second.id,
    );
    const emptyComplete = await req("POST", `/sessions/${fs2.id}/complete`, { participant: tok(5), body: {} });
    check(
      "submit feedback with required slides empty → INVALID_ANSWER",
      emptyComplete.json?.error?.code === "INVALID_ANSWER",
      emptyComplete,
    );
    const required = st0.slides.filter((x: { settings: { required?: boolean } }) => x.settings.required === true);
    for (const sl of required) {
      const ratings = Object.fromEntries(sl.options.map((o: { id: string }) => [o.id, 4]));
      const r = await req("POST", `/sessions/${fs2.id}/responses`, {
        participant: tok(5),
        body: { slide_id: sl.id, answer: { ratings }, client_submission_id: `smoke-fb-${sl.id.slice(0, 8)}` },
      });
      if (r.status !== 200) check(`answer required slide ${sl.title}`, false, r.json);
    }
    check(
      "submit feedback once the required slides are answered",
      (await req("POST", `/sessions/${fs2.id}/complete`, { participant: tok(5), body: {} })).status === 200,
    );
    check(
      "completed_at is set",
      (await req("GET", `/sessions/${fs2.id}/participant-state`, { participant: tok(5) })).json.completed_at !== null,
    );

    console.log("Reports (phase 5)");
    const sr = await req("GET", `/sessions/${fs2.id}/report`, { admin: A });
    check(
      "session report: rows, totals, non-responders add up",
      sr.status === 200 &&
        sr.json.rows.length === sr.json.totals.expected &&
        sr.json.totals.responded + sr.json.non_responders.length === sr.json.totals.expected,
    );
    const row = sr.json.rows.find(
      (r: { participant: { mobile: string } }) => r.participant.mobile === prog.sample_links[5].mobile,
    );
    check(
      "each answer sits next to the person (name, mobile, company)",
      row &&
        row.answers.length === required.length &&
        !!row.participant.company_name &&
        row.answers[0].display.length > 0,
    );
    check(
      "quiz session report carries the leaderboard",
      (await req("GET", `/sessions/${qs.id}/report`, { admin: A })).json.leaderboard !== null,
    );
    const pr = await req("GET", `/programs/${prog.id}/report`, { admin: A });
    check(
      "program report",
      pr.status === 200 && pr.json.quiz.sessions.length >= 1 && Array.isArray(pr.json.feedback.statements),
    );
    const trainerId = prog.id && (await req("GET", `/programs/${prog.id}`, { admin: A })).json.trainers[0].trainer_id;
    const tr = await req("GET", `/trainers/${trainerId}/report`, { admin: A });
    check(
      "trainer report has no participant names",
      tr.status === 200 && !JSON.stringify(tr.json).includes(prog.sample_links[4].name),
    );
    const companyId = (await req("GET", `/programs/${prog.id}`, { admin: A })).json.company.id;
    const hidden = await req("GET", `/companies/${companyId}/report`, { admin: A });
    const shown = await req("GET", `/companies/${companyId}/report?include_names=true`, { admin: A });
    check(
      "company report hides names unless asked",
      hidden.json.programs.every((x: { participants: unknown }) => x.participants === null) &&
        shown.json.programs.some((x: { participants: unknown[] | null }) => (x.participants?.length ?? 0) > 0),
    );
    check(
      "presenter cannot open reports → 403",
      (await req("GET", `/sessions/${fs2.id}/report`, { admin: pres })).status === 403,
    );

    console.log("Trainer read-only link (phase 5)");
    const link1 = await req("POST", `/trainers/${trainerId}/view-link`, { admin: A });
    const t1 = (link1.json.link_url as string).split("/t/")[1] as string;
    check("link made", link1.status === 201 && t1.length >= 40);
    const view = await req("GET", "/trainer-view/report", { trainer: t1 });
    check(
      "the link opens that trainer's combined report",
      view.status === 200 &&
        view.json.trainer.id === trainerId &&
        !JSON.stringify(view.json).includes(prog.sample_links[4].name),
    );
    check("no token → TOKEN_MISSING", (await req("GET", "/trainer-view/report")).json.error.code === "TOKEN_MISSING");
    await req("POST", `/trainers/${trainerId}/view-link`, { admin: A });
    check(
      "a new link revokes the old one → TOKEN_REVOKED",
      (await req("GET", "/trainer-view/report", { trainer: t1 })).json.error.code === "TOKEN_REVOKED",
    );

    console.log("Emailed feedback form and the Development Team stand-in");
    const form = await req("GET", "/event-feedback/2868/form");
    check(
      "public form by event id",
      form.status === 200 &&
        form.json.event_id === 2868 &&
        form.json.question_count === 5 &&
        !JSON.stringify(form.json).includes("is_correct"),
    );
    check(
      "unknown event → NOT_FOUND",
      (await req("GET", "/event-feedback/999999/form")).json.error.code === "NOT_FOUND",
    );
    const setup = await req("GET", `/programs/${prog.id}/event-feedback`, { admin: A });
    check("admin sees the published form", setup.json.event_id === 2868 && setup.json.form !== null);
    const again = await req("PUT", `/programs/${prog.id}/event-feedback`, {
      admin: A,
      body: { template_deck_id: fbTpl.id },
    });
    check(
      "publishing again keeps question numbers",
      JSON.stringify(again.json.form.screens.map((x: { question_id: number | null }) => x.question_id)) ===
        JSON.stringify(setup.json.form.screens.map((x: { question_id: number | null }) => x.question_id)),
    );
    const ROOT = BASE.replace("/api/mock", "");
    const dev = async (path: string, body: unknown) => {
      const r = await fetch(`${ROOT}/api/devteam${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: r.status, json: (await r.json()) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
    };
    const demo = live.feedback_links.find((l: { scenario: string }) => l.scenario === "valid");
    const demoToken = new URL(demo.url).searchParams.get("token");
    const ids = { event_id: demo.event_id, participant_id: demo.participant_id, token: demoToken };
    const v1 = await dev("/session/validate", ids);
    check(
      "API 1 (stand-in) accepts a good link",
      v1.status === 200 && v1.json.valid === true && v1.json.success === true,
      v1.json,
    );
    check(
      "API 1 refuses a wrong token (403)",
      (await dev("/session/validate", { ...ids, token: "not-the-right-token" })).status === 403,
    );
    check(
      "API 2 saves all answers in one request",
      (
        await dev("/response/save", {
          ...ids,
          responses: [
            { question_id: 1, answer: "5" },
            { question_id: 2, answer: "Real examples" },
          ],
        })
      ).json.success === true,
    );
    check(
      "a second save is refused (409, Completed)",
      (await dev("/response/save", { ...ids, responses: [{ question_id: 1, answer: "1" }] })).status === 409,
    );
    check("API 1 now says Completed", (await dev("/session/validate", ids)).json.status === "Completed");
    const expired = live.feedback_links.find((l: { scenario: string }) => l.scenario === "expired");
    const exp = await dev("/session/validate", {
      event_id: expired.event_id,
      participant_id: expired.participant_id,
      token: new URL(expired.url).searchParams.get("token"),
    });
    check("an expired link → 410", exp.status === 410);

    console.log("Participants: add and import (sync endpoint)");
    const sync = (participants: unknown[]) =>
      req("POST", `/programs/${prog.id}/participants/sync`, {
        admin: A,
        body: { participants, remove_missing: false },
      });
    const first = await sync([
      { full_name: "Smoke One", mobile: "9822055501" },
      { full_name: "Smoke Two", mobile: "98220 55501" },
    ]);
    check("two people on one number are two people", first.json.created === 2);
    const second2 = await sync([
      { full_name: "Smoke One", mobile: "9822055501" },
      { full_name: "Smoke Two", mobile: "9822055501" },
    ]);
    check("listing them again adds nobody", second2.json.created === 0 && second2.json.unchanged === 2, second2.json);
  }
  await req("POST", "/_dev/reset");
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

export {}; // a module, so its top-level names do not clash with other scripts
