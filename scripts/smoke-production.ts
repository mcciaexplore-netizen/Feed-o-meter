/**
 * End-to-end check of a real installation (production mode, SQLite database). It starts the BUILT app itself on a
 * spare port with a brand-new temporary database, walks through the whole job, stops the app, starts it again on the
 * same database and checks that everything is still there. Nothing in data/ or .mock-data/ is touched.
 *
 *   npx next build                      (once; or: PULSE_DIST_DIR=.next-prodtest npx next build)
 *   npm run smoke:production            (uses the .next folder)
 *   PULSE_DIST_DIR=.next-prodtest npm run smoke:production
 *   npm run smoke:production -- 3100    (another port)
 */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = Number(process.argv[2] ?? 3100);
const BASE = `http://127.0.0.1:${PORT}`;
const API = `${BASE}/api/v1`;
const ROOT = process.cwd();
const ADMIN = { email: "owner@mcciapune.test", password: "a-long-first-password", name: "Smoke Owner" };
const PORTAL_KEY = "smoke-portal-key-0123456789";
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mccia-smoke-"));

let passes = 0;
let failures = 0;
function check(name: string, ok: boolean, extra?: unknown) {
  if (ok) {
    passes++;
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.log(`  FAIL ${name}`, extra === undefined ? "" : JSON.stringify(extra));
  }
}

async function req(
  method: string,
  p: string,
  opts: { body?: unknown; admin?: string; participant?: string; apiKey?: string; ip?: string; base?: string } = {},
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.admin) headers.Authorization = `Bearer ${opts.admin}`;
  if (opts.participant) headers["X-Participant-Token"] = opts.participant;
  if (opts.apiKey) headers["X-Api-Key"] = opts.apiKey;
  if (opts.ip) headers["X-Forwarded-For"] = opts.ip;
  const res = await fetch((opts.base ?? API) + p, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON (a page) */
  }
  return { status: res.status, json, headers: res.headers, text };
}

// ---------- starting and stopping the built app ----------
let server: ChildProcess | null = null;
let serverLog = "";

async function start(): Promise<void> {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const env: Record<string, string | undefined> = {
    ...process.env,
    NODE_ENV: "production",
    MCCIA_MODE: "production",
    MCCIA_DATA_DIR: dataDir,
    MCCIA_ADMIN_EMAIL: ADMIN.email,
    MCCIA_ADMIN_PASSWORD: ADMIN.password,
    MCCIA_ADMIN_NAME: ADMIN.name,
    PORTAL_API_KEY: PORTAL_KEY,
    DEVTEAM_API_BASE_URL: "",
    DEVTEAM_APP_KEY: "",
    NODE_NO_WARNINGS: "1",
  };
  server = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(PORT)], {
    cwd: ROOT,
    env: env as NodeJS.ProcessEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  serverLog = "";
  server.stdout?.on("data", (d) => (serverLog += String(d)));
  server.stderr?.on("data", (d) => (serverLog += String(d)));
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw new Error(`The app stopped while starting:\n${serverLog}`);
    try {
      const r = await fetch(`${API}/auth/me`);
      if (r.status > 0) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`The app did not start within a minute:\n${serverLog}`);
}

async function stop(): Promise<void> {
  const s = server;
  server = null;
  if (!s || s.exitCode !== null) return;
  const exited = new Promise<void>((r) => s.once("exit", () => r()));
  s.kill();
  await Promise.race([exited, new Promise((r) => setTimeout(r, 8000))]);
  // give Windows a moment to let go of the database file
  await new Promise((r) => setTimeout(r, 500));
}

// ---------- the checks ----------
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function firstRun() {
  console.log("A real installation: closed doors");
  check("the test data endpoints are gone (/api/v1/_dev/info → 404)", (await req("GET", "/_dev/info")).status === 404);
  check(
    "the test backend is off (/api/mock/auth/me → 404)",
    (await req("GET", "/auth/me", { base: `${BASE}/api/mock` })).status === 404,
  );
  check("the developer page is off (/dev → 404)", (await req("GET", "/dev", { base: BASE })).status === 404);
  const hdr = (await req("GET", "/auth/me")).headers;
  check(
    "security headers are sent",
    hdr.get("x-content-type-options") === "nosniff" &&
      hdr.get("referrer-policy") === "no-referrer" &&
      !!hdr.get("x-frame-options"),
  );
  const dt = await req("POST", "/session/validate", {
    base: `${BASE}/api/devteam`,
    body: { event_id: 1, participant_id: 1, token: "abcdefgh12345678" },
  });
  check("the Development Team link says 'not configured' (503) until it is set up", dt.status === 503, dt.status);

  console.log("Sign in");
  const old = await req("POST", "/auth/login", {
    body: { email: "admin@mccia.test", password: "pulse-admin-1" },
    ip: "10.1.0.1",
  });
  check("the demo logins do not exist", old.status === 401);
  const bad = await req("POST", "/auth/login", {
    body: { email: ADMIN.email, password: "wrong-password" },
    ip: "10.1.0.2",
  });
  check("wrong password → 401", bad.status === 401 && bad.json.error.code === "INVALID_CREDENTIALS");
  const login = await req("POST", "/auth/login", {
    body: { email: ADMIN.email, password: ADMIN.password },
    ip: "10.1.0.3",
  });
  check("the first admin signs in", login.status === 200 && typeof login.json.token === "string", login.json);
  const A = login.json.token as string;
  const me = await req("GET", "/auth/me", { admin: A });
  check("GET /auth/me shows the admin as super admin", me.json.email === ADMIN.email && me.json.role === "super_admin");

  console.log("An empty start");
  const dash = await req("GET", "/dashboard", { admin: A });
  check(
    "dashboard is empty, not demo data",
    dash.status === 200 && dash.json.upcoming_sessions.length === 0,
    dash.json,
  );
  check("no companies", (await req("GET", "/companies", { admin: A })).json.total === 0);
  check("no programs", (await req("GET", "/programs", { admin: A })).json.total === 0);
  const tpls = (await req("GET", "/decks?template=true", { admin: A })).json.items as Row[];
  const fbTpl = tpls.find((d) => d.title === "Standard CBP Trainer Feedback");
  check(
    "the two starting templates are there",
    tpls.length === 2 && !!fbTpl && tpls.some((d) => /Quiz template/.test(d.title)),
    tpls.map((t) => t.title),
  );

  console.log("Company, program, participants (the registration portal)");
  const co = await req("POST", "/companies", { admin: A, body: { name: "Smoke Industries", city: "Pune" } });
  check("create company", co.status === 201, co.json);
  const prog = await req("POST", "/programs", {
    admin: A,
    body: {
      title: "Smoke Leadership Programme",
      company_id: co.json.id,
      start_date: "2026-12-01",
      end_date: "2026-12-03",
      external_program_id: "PORTAL-777",
    },
  });
  check("create program", prog.status === 201, prog.json);
  const P = prog.json.id as string;
  const people = [
    { full_name: "Asha Kulkarni", mobile: "9822011111", department: "HR" },
    { full_name: "Ravi Deshmukh", mobile: "9822022222", department: "Sales" },
    { full_name: "Meera Joshi", mobile: "9822033333", department: "Finance" },
  ];
  const noKey = await req("POST", `/programs/${P}/participants/sync`, { body: { participants: people } });
  check(
    "the portal without its key → 401 PORTAL_KEY_INVALID",
    noKey.status === 401 && noKey.json.error.code === "PORTAL_KEY_INVALID",
  );
  const wrongKey = await req("POST", `/programs/${P}/participants/sync`, {
    apiKey: "not-the-key",
    body: { participants: people },
  });
  check("the portal with a wrong key → 401", wrongKey.status === 401);
  const demoKey = await req("POST", `/programs/${P}/participants/sync`, {
    apiKey: "dev-portal-key",
    body: { participants: people },
  });
  check("the test key does not work on a real installation", demoKey.status === 401);
  const sync = await req("POST", `/programs/${P}/participants/sync`, {
    apiKey: PORTAL_KEY,
    body: { participants: people },
  });
  check("the portal syncs 3 people with the real key", sync.status === 200 && sync.json.created === 3, sync.json);
  const links = await req("GET", `/programs/${P}/links`, { apiKey: PORTAL_KEY });
  check("3 personal links", links.status === 200 && links.json.items.length === 3, links.json);
  const link = (i: number) => String(links.json.items[i].link_url).split("/p/")[1] as string;
  const page = await req("GET", `/p/${link(0)}`, { base: BASE });
  check(
    "a personal link opens the participant page",
    page.status === 200 && /text\/html/.test(page.headers.get("content-type") ?? ""),
  );

  console.log("A feedback session, answered on phones");
  const sess = await req("POST", `/programs/${P}/sessions`, {
    admin: A,
    body: {
      title: "Day 1 feedback",
      template_deck_id: fbTpl!.id,
      pace_mode: "audience",
      allow_walkins: false,
      results_hidden: false,
    },
  });
  check("create a session from the template", sess.status === 201, sess.json);
  const S = sess.json.id as string;
  check("start the session", (await req("POST", `/sessions/${S}/start`, { admin: A })).status === 200);
  const st = (await req("GET", `/sessions/${S}/participant-state`, { participant: link(0) })).json;
  check("the phone gets the 5 questions", st.slides?.length === 5, st.slides?.length);
  const answerFor = (slide: Row, n: number) => {
    if (slide.type === "scales") return { ratings: Object.fromEntries(slide.options.map((o: Row) => [o.id, n])) };
    if (slide.type === "multiple_choice") return { option_ids: [slide.options[0].id] };
    return { text: "More time for group work, please." };
  };
  let answered = 0;
  for (const [pi, score] of [
    [0, 5],
    [1, 4],
  ] as const) {
    for (const slide of st.slides as Row[]) {
      if (!["scales", "multiple_choice", "open_ended"].includes(slide.type)) continue;
      const r = await req("POST", `/sessions/${S}/responses`, {
        participant: link(pi),
        body: {
          slide_id: slide.id,
          answer: answerFor(slide, score),
          client_submission_id: `smoke-${pi}-${slide.id.slice(0, 8)}`,
        },
      });
      if (r.status === 200) answered++;
      else check(`answer "${slide.title}" for person ${pi + 1}`, false, r.json);
    }
    const done = await req("POST", `/sessions/${S}/complete`, { participant: link(pi), body: {} });
    check(`person ${pi + 1} submits the feedback`, done.status === 200, done.json);
  }
  check("10 answers were accepted (5 questions x 2 people)", answered === 10, answered);

  console.log("The report");
  const rep = await req("GET", `/sessions/${S}/report`, { admin: A });
  check(
    "the report counts 2 of 3 as responded",
    rep.status === 200 && rep.json.totals.expected === 3 && rep.json.totals.responded === 2,
    rep.json?.totals,
  );
  check(
    "the one who did not answer is listed",
    rep.json.non_responders.length === 1 && rep.json.non_responders[0].full_name === "Meera Joshi",
    rep.json.non_responders,
  );
  const row = rep.json.rows.find((r: Row) => r.participant.full_name === "Asha Kulkarni");
  check(
    "each answer sits next to the person's name, mobile and company",
    !!row &&
      row.participant.mobile === "9822011111" &&
      row.participant.company_name === "Smoke Industries" &&
      row.answers.length === 5,
    row?.participant,
  );

  return { A, P, S, link0: link(0) };
}

async function afterRestart(k: { A: string; P: string; S: string; link0: string }) {
  console.log("After stopping and starting the app again (same database)");
  const login = await req("POST", "/auth/login", {
    body: { email: ADMIN.email, password: ADMIN.password },
    ip: "10.2.0.1",
  });
  check("the admin signs in again with the same password (the hash was saved)", login.status === 200, login.json);
  const A = login.json.token as string;
  check("the old sign-in token still works too", (await req("GET", "/auth/me", { admin: k.A })).status === 200);
  check("the company is still there", (await req("GET", "/companies", { admin: A })).json.total === 1);
  const parts = await req("GET", `/programs/${k.P}/participants`, { admin: A });
  check(
    "the 3 participants are still there (listed by name)",
    parts.json.total === 3 &&
      parts.json.items[0].participant.full_name === "Asha Kulkarni" &&
      parts.json.items[2].participant.full_name === "Ravi Deshmukh",
    parts.json?.items?.map((i: Row) => i.participant?.full_name),
  );
  const rep = await req("GET", `/sessions/${k.S}/report`, { admin: A });
  check(
    "both people's answers are still in the report",
    rep.json.totals.responded === 2 && rep.json.rows.length === 3,
    rep.json?.totals,
  );
  const st = await req("GET", `/sessions/${k.S}/participant-state`, { participant: k.link0 });
  check(
    "the personal link still works and shows the person as finished",
    st.status === 200 && st.json.completed_at !== null,
    st.json?.completed_at,
  );
  const day = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  check("today's backup copy exists", fs.existsSync(path.join(dataDir, "backups", `mccia-${day}.db`)));
  check("the database file exists", fs.existsSync(path.join(dataDir, "mccia.db")));
}

async function main() {
  console.log(`Production smoke test (built app on port ${PORT}, temporary database in ${dataDir})\n`);
  try {
    await start();
    const k = await firstRun();
    // the app saves within a fraction of a second; wait, then stop it like a restart would
    await new Promise((r) => setTimeout(r, 1500));
    await stop();
    await start();
    await afterRestart(k);
  } catch (e) {
    failures++;
    console.log("  FAIL the test could not finish:", e instanceof Error ? e.message : e);
  } finally {
    await stop();
    try {
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch {
      console.log(`  (could not delete the temporary folder ${dataDir}; it is safe to delete by hand)`);
    }
  }
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}

void main();

export {}; // a module, so its top-level names do not clash with other scripts
