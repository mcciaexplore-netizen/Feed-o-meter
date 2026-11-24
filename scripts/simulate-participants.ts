/**
 * Simulate many participants answering a live, presenter-paced session at the same time, so you can watch the
 * projector and presenter view keep up. Works against the mock backend (or a real API with the same contract).
 *
 * Usage (same on Windows PowerShell and Mac):
 *   npm run simulate -- --session 123456            join code or session id
 *   npm run simulate -- --session 123456 --count 100 --advance 25
 *
 * Options
 *   --base http://localhost:3000   app address (mock API at /api/mock)
 *   --api <url>                    API base instead (e.g. a real backend); default <base>/api/mock
 *   --session <code|id>            the session (presenter-paced). Required.
 *   --count 50                     how many simulated phones
 *   --advance 0                    seconds per slide if the script should move the slides itself (0 = you present)
 *   --duration 300                 stop after this many seconds (Ctrl+C stops earlier)
 *   --email / --password           admin login (defaults: the seeded mock admin)
 *   --start                        start the session if it is still a draft
 *
 * Simulated participants are added to the program through the normal participant sync endpoint
 * ("Sim Participant 31" …) when the program has fewer than --count people. Reset seed data to remove them.
 */
const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1]!.startsWith("--") ? all[i + 1]! : "true"]);
    return acc;
  }, []),
);
const BASE = (args.base ?? "http://localhost:3000").replace(/\/$/, "");
const API = (args.api ?? `${BASE}/api/mock`).replace(/\/$/, "");
const COUNT = Number(args.count ?? 50);
const ADVANCE = Number(args.advance ?? 0);
const DURATION = Number(args.duration ?? 300);
const POLL_MS = 1500;

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// ---------- metrics ----------
const timings: Record<string, number[]> = { "phone state": [], answer: [], "presenter live": [] };
const errors = new Map<string, number>();
let answers = 0;
let requests = 0;
function note(kind: string, ms: number) {
  timings[kind]!.push(ms);
  if (timings[kind]!.length > 5000) timings[kind]!.splice(0, 2500);
}
function fail(code: string) {
  errors.set(code, (errors.get(code) ?? 0) + 1);
}
const pct = (xs: number[], p: number) =>
  xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))]! : 0;

async function http(
  method: string,
  path: string,
  opts: { body?: unknown; admin?: string; token?: string; kind?: string } = {},
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.admin) headers.Authorization = `Bearer ${opts.admin}`;
  if (opts.token) headers["X-Participant-Token"] = opts.token;
  const t0 = performance.now();
  requests += 1;
  try {
    const res = await fetch(API + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    const json = (await res.json().catch(() => null)) as Json;
    if (opts.kind) note(opts.kind, performance.now() - t0);
    if (!res.ok) fail(json?.error?.code ?? `HTTP_${res.status}`);
    return { ok: res.ok, status: res.status, json };
  } catch {
    fail("NETWORK_ERROR");
    return { ok: false, status: 0, json: null as Json };
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

/** A valid random answer for a phone slide. */
function answerFor(slide: Json): Json | null {
  const opts: Json[] = slide.options ?? [];
  const s = slide.settings ?? {};
  switch (slide.type) {
    case "multiple_choice": {
      if (!s.multi_select) return { option_ids: [pick(opts).id] };
      const max = s.max_selections ?? opts.length;
      const chosen = opts
        .filter(() => Math.random() < 0.4)
        .slice(0, max)
        .map((o) => o.id);
      return { option_ids: chosen.length ? chosen : [opts[0].id] };
    }
    case "word_cloud":
      return {
        words: [pick(["Useful", "Practical", "Engaging", "Clear", "Insightful", "Interactive", "Long", "Fun"])].slice(
          0,
          s.max_entries ?? 1,
        ),
      };
    case "open_ended":
      return {
        text: pick([
          "Great examples",
          "More practice time please",
          "Very useful session",
          "Loved the role plays",
          "Slides were clear",
        ]),
      };
    case "scales": {
      const min = s.min ?? 1;
      const max = s.max ?? 5;
      return {
        ratings: Object.fromEntries(
          opts.map((o) => [o.id, Math.max(min, Math.min(max, Math.round(rnd(max - 2, max + 0.4))))]),
        ),
      };
    }
    case "ranking":
      return { order: [...opts].sort(() => Math.random() - 0.5).map((o) => o.id) };
    case "hundred_points": {
      const parts = opts.map(() => Math.random());
      const sum = parts.reduce((a, b) => a + b, 0);
      const pts = parts.map((p) => Math.floor((p / sum) * 100));
      pts[0]! += 100 - pts.reduce((a, b) => a + b, 0);
      return { points: Object.fromEntries(opts.map((o, i) => [o.id, pts[i]])) };
    }
    case "grid_2x2": {
      const min = s.min ?? 0;
      const max = s.max ?? 10;
      return {
        positions: Object.fromEntries(
          opts.map((o) => [o.id, { x: Math.round(rnd(min, max)), y: Math.round(rnd(min, max)) }]),
        ),
      };
    }
    case "guess_number":
      return { value: Math.round(rnd(s.min ?? 0, s.max ?? 100)) };
    case "quick_form":
      return {
        fields: Object.fromEntries(
          opts.map((o, i) => [
            o.id,
            o.meta?.field_type === "checkbox"
              ? true
              : o.meta?.field_type === "number"
                ? 1000 + i
                : o.meta?.field_type === "email"
                  ? "sim@example.org"
                  : o.meta?.field_type === "dropdown"
                    ? (o.meta.choices?.[0] ?? "")
                    : "Sim answer",
          ]),
        ),
      };
    default:
      return null;
  }
}

async function phone(token: string, sessionId: string, until: number) {
  const done = new Set<string>();
  const asked = new Set<string>();
  await sleep(rnd(0, 3000)); // people open the link at different moments
  while (Date.now() < until) {
    const st = await http("GET", `/sessions/${sessionId}/participant-state`, { token, kind: "phone state" });
    const slide = st.json?.current_slide;
    if (st.ok && slide && !st.json.slide_state?.voting_locked) {
      if (slide.type === "qna" && !asked.has(slide.id) && Math.random() < 0.25) {
        asked.add(slide.id);
        await sleep(rnd(2000, 8000));
        await http("POST", `/sessions/${sessionId}/qna`, {
          token,
          body: {
            slide_id: slide.id,
            text: pick([
              "How do I apply this with my team?",
              "Can we get the slides?",
              "What if the other person interrupts?",
            ]),
          },
        });
      } else if (slide.type === "qna" && Math.random() < 0.2) {
        const q = (st.json.results?.questions ?? []).find((x: Json) => !x.is_mine && !x.upvoted_by_me);
        if (q) await http("POST", `/qna/${q.id}/upvote`, { token });
      } else if (!done.has(slide.id) && !st.json.my_responses?.some((r: Json) => r.slide_id === slide.id)) {
        const answer = answerFor(slide);
        if (answer) {
          done.add(slide.id);
          if (Math.random() < 0.92) {
            // most people answer within a few seconds; some never do
            await sleep(rnd(1500, 9000));
            const r = await http("POST", `/sessions/${sessionId}/responses`, {
              token,
              kind: "answer",
              body: { slide_id: slide.id, answer, client_submission_id: `sim-${token.slice(0, 8)}-${slide.id}` },
            });
            if (r.ok) answers += 1;
          }
        }
      }
    }
    await sleep(POLL_MS + rnd(-200, 300));
  }
}

async function main() {
  if (!args.session) {
    console.log("Give the session: npm run simulate -- --session <join code or session id>");
    process.exit(1);
  }
  const login = await http("POST", "/auth/login", {
    body: { email: args.email ?? "admin@mccia.test", password: args.password ?? "pulse-admin-1" },
  });
  if (!login.ok) throw new Error(`Admin login failed (${login.json?.error?.code}). Pass --email and --password.`);
  const A = login.json.token as string;

  // find the session by id or join code
  let session: Json = null;
  if (/^[0-9a-f-]{36}$/.test(args.session))
    session = (await http("GET", `/sessions/${args.session}`, { admin: A })).json;
  else {
    const programs = (await http("GET", "/programs?page_size=200", { admin: A })).json.items as Json[];
    for (const p of programs) {
      const list = (await http("GET", `/programs/${p.id}/sessions`, { admin: A })).json.items as Json[];
      session = list.find((s) => s.join_code === args.session && s.status !== "closed") ?? session;
    }
  }
  if (!session?.id) throw new Error(`No open session with id or join code ${args.session}.`);
  if (session.pace_mode !== "presenter")
    throw new Error("This simulator drives presenter-paced sessions. Self-paced simulation comes with Phase 4.");
  if (session.status === "draft") {
    if (!args.start) throw new Error("The session has not started. Start it in the presenter view, or add --start.");
    await http("POST", `/sessions/${session.id}/start`, { admin: A });
  }

  // enough participants?
  let links = (await http("GET", `/programs/${session.program_id}/links`, { admin: A })).json.items as Json[];
  if (links.length < COUNT) {
    const extra = Array.from({ length: COUNT - links.length }, (_, i) => {
      const n = links.length + i + 1;
      return {
        registration_id: `SIM-${n}`,
        full_name: `Sim Participant ${n}`,
        mobile: `7${String(100000000 + n).slice(-9)}`,
      };
    });
    const sync = await http("POST", `/programs/${session.program_id}/participants/sync`, {
      admin: A,
      body: { participants: extra, remove_missing: false },
    });
    console.log(`Added ${sync.json?.created ?? 0} simulated participants to the program.`);
    links = (await http("GET", `/programs/${session.program_id}/links`, { admin: A })).json.items as Json[];
  }
  const tokens = links.slice(0, COUNT).map((l) => String(l.link_url).split("/p/")[1]!);

  const until = Date.now() + DURATION * 1000;
  console.log(
    `\nSimulating ${tokens.length} phones on "${session.title}" (code ${session.join_code}) for ${DURATION}s.`,
  );
  console.log(`Open the presenter view:  ${BASE}/present/${session.id}/presenter`);
  console.log(`Open the projector:       ${BASE}/present/${session.id}`);
  console.log(
    ADVANCE ? `Slides move every ${ADVANCE}s automatically.\n` : "Move the slides yourself in the presenter view.\n",
  );

  // a presenter screen polling live state, like the projector does
  const presenter = (async () => {
    let lastMove = Date.now();
    while (Date.now() < until) {
      const live = await http("GET", `/sessions/${session.id}/live`, { admin: A, kind: "presenter live" });
      if (ADVANCE && live.ok && Date.now() - lastMove > ADVANCE * 1000 && live.json.next_slide) {
        await http("POST", `/sessions/${session.id}/control`, {
          admin: A,
          body: { action: "goto_slide", slide_id: live.json.next_slide.id },
        });
        lastMove = Date.now();
      }
      await sleep(POLL_MS);
    }
  })();

  const report = setInterval(async () => {
    const live = await http("GET", `/sessions/${session.id}/live`, { admin: A });
    const l = live.json ?? {};
    const line = (k: string) =>
      `${k}: p50 ${Math.round(pct(timings[k]!, 50))} ms, p95 ${Math.round(pct(timings[k]!, 95))} ms, max ${Math.round(Math.max(0, ...timings[k]!))} ms`;
    console.log(
      `[${new Date().toLocaleTimeString()}] slide ${(l.current_slide_index ?? -1) + 1} (${l.current_slide?.type ?? "-"}) · ${l.response_count ?? 0}/${l.expected_count ?? 0} responded · ${l.online_count ?? 0} online · ${answers} answers sent · ${requests} requests`,
    );
    console.log(`   ${line("phone state")} | ${line("answer")} | ${line("presenter live")}`);
    if (errors.size) console.log(`   errors: ${[...errors.entries()].map(([k, v]) => `${k} ×${v}`).join(", ")}`);
  }, 5000);

  process.on("SIGINT", () => {
    console.log("\nStopped.");
    process.exit(0);
  });
  await Promise.all([presenter, ...tokens.map((t) => phone(t, session.id, until))]);
  clearInterval(report);
  console.log("\nDone.");
  const bad = [...errors.entries()].filter(
    ([k]) => !["SLIDE_NOT_ACTIVE", "VOTING_LOCKED", "QNA_LIMIT_REACHED"].includes(k),
  );
  console.log(
    bad.length ? `Unexpected errors: ${bad.map(([k, v]) => `${k} ×${v}`).join(", ")}` : "No unexpected errors.",
  );
  console.log(
    `State p95 ${Math.round(pct(timings["phone state"]!, 95))} ms · answer p95 ${Math.round(pct(timings.answer!, 95))} ms · presenter p95 ${Math.round(pct(timings["presenter live"]!, 95))} ms`,
  );
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});

export {}; // a module, so its top-level names do not clash with other scripts
