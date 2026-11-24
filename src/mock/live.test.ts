/** Live session rules (BACKEND-RULES.md §4, §5, §7), tested on the mock handlers with fresh seed data. */
import { beforeEach, describe, expect, it } from "vitest";
import type { LiveState, ParticipantState } from "@/lib/schemas";
import type { MockDb, SessionRow } from "./db";
import { MockError, resolveParticipant, type Ctx } from "./http";
import { deckHandlers } from "./handlers/decks";
import { liveHandlers } from "./handlers/live";
import { participantHandlers } from "./handlers/participant";
import { buildSeed } from "./seed";
import { deckSlides, slideOptions } from "./util";

let d: MockDb;
let n = 0;
const admin = () => d.admin_users[0]!;
function ctx(over: Partial<Ctx>): Ctx {
  return {
    req: new Request("http://localhost/t"),
    d,
    params: {},
    query: {},
    body: undefined,
    admin: admin(),
    participant: null,
    ip: `10.9.0.${++n}`,
    baseUrl: "http://localhost:3000",
    ...over,
  };
}
const auth = (token: string) =>
  resolveParticipant(d, new Request("http://x", { headers: { "x-participant-token": token } }));
const call = <T>(name: keyof typeof liveHandlers, over: Partial<Ctx>) => liveHandlers[name]!(ctx(over)) as T;
function errCode(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    if (e instanceof MockError) return e.code;
    throw e;
  }
  return "no error";
}

let session: SessionRow;
let tokens: string[];
beforeEach(() => {
  d = buildSeed();
  const program = d.programs.find((p) => p.title === "Effective Communication")!;
  // a presenter-paced live poll built from the feedback template
  const tpl = d.decks.find((x) => x.is_template && x.template_category === "feedback")!;
  const created = deckHandlers.createSession!(
    ctx({
      params: { id: program.id },
      body: {
        title: "Live poll",
        template_deck_id: tpl.id,
        pace_mode: "presenter",
        allow_walkins: false,
        results_hidden: false,
      },
    }),
  ) as { id: string };
  session = d.sessions.find((s) => s.id === created.id)!;
  tokens = d.program_participants.filter((pp) => pp.program_id === program.id).map((pp) => pp.access_token);
});

const slideOf = (type: string) => deckSlides(d, session.deck_id).find((s) => s.type === type)!;
const state = (token: string) =>
  call<ParticipantState>("participantState", { params: { id: session.id }, participant: auth(token) });
const goto = (slideId: string) =>
  call<LiveState>("controlSession", { params: { id: session.id }, body: { action: "goto_slide", slide_id: slideId } });
const submit = (token: string, slideId: string, answer: unknown, sub = `sub-${++n}-xxxx`) =>
  call<{ replayed: boolean }>("submitResponse", {
    params: { id: session.id },
    participant: auth(token),
    body: { slide_id: slideId, answer, client_submission_id: sub },
  });

describe("session lifecycle", () => {
  it("draft sessions make phones wait; start puts the first slide on screen", () => {
    expect(errCode(() => state(tokens[0]!))).toBe("SESSION_NOT_LIVE");
    call("startSession", { params: { id: session.id } });
    expect(errCode(() => call("startSession", { params: { id: session.id } }))).toBe("SESSION_ALREADY_LIVE");
    const s = state(tokens[0]!);
    expect(s.current_slide?.type).toBe("join_instructions");
    const live = call<LiveState>("liveState", { params: { id: session.id } });
    expect(live.joined_count).toBe(1);
    expect(live.expected_count).toBe(30);
  });

  it("closed sessions refuse answers but still return state; reopening keeps or replaces the code", () => {
    call("startSession", { params: { id: session.id } });
    const mc = slideOf("multiple_choice");
    goto(mc.id);
    call("endSession", { params: { id: session.id } });
    expect(errCode(() => submit(tokens[0]!, mc.id, { option_ids: [slideOptions(d, mc.id)[0]!.id] }))).toBe(
      "SESSION_CLOSED",
    );
    expect(state(tokens[0]!).session.status).toBe("closed");
    const code = session.join_code;
    const other = d.sessions.find((s) => s.id !== session.id && s.status !== "closed")!;
    other.join_code = code; // someone else took the code meanwhile
    call("reopenSession", { params: { id: session.id } });
    expect(session.status).toBe("live");
    expect(session.join_code).not.toBe(code);
  });

  it("a token from another program cannot see this session", () => {
    call("startSession", { params: { id: session.id } });
    const other = d.program_participants.find((pp) => pp.program_id !== session.program_id)!;
    expect(errCode(() => state(other.access_token))).toBe("NOT_IN_PROGRAM");
  });
});

describe("answering on a presenter-paced slide", () => {
  beforeEach(() => {
    call("startSession", { params: { id: session.id } });
  });

  it("only the current slide accepts answers; locked slides refuse", () => {
    const mc = slideOf("multiple_choice");
    const opt = slideOptions(d, mc.id)[0]!.id;
    expect(errCode(() => submit(tokens[0]!, mc.id, { option_ids: [opt] }))).toBe("SLIDE_NOT_ACTIVE");
    goto(mc.id);
    submit(tokens[0]!, mc.id, { option_ids: [opt] });
    call("controlSession", { params: { id: session.id }, body: { action: "lock" } });
    expect(errCode(() => submit(tokens[1]!, mc.id, { option_ids: [opt] }))).toBe("VOTING_LOCKED");
  });

  it("validates answers, allows changes when the slide allows it, and replays retries safely", () => {
    const mc = slideOf("multiple_choice");
    goto(mc.id);
    const [a, b] = slideOptions(d, mc.id);
    expect(errCode(() => submit(tokens[0]!, mc.id, { option_ids: ["00000000-0000-4000-a000-000000000000"] }))).toBe(
      "INVALID_ANSWER",
    );
    submit(tokens[0]!, mc.id, { option_ids: [a!.id] }, "same-retry-id");
    expect(submit(tokens[0]!, mc.id, { option_ids: [a!.id] }, "same-retry-id").replayed).toBe(true);
    submit(tokens[0]!, mc.id, { option_ids: [b!.id] }); // change (allowed by default)
    expect(d.responses.filter((r) => r.slide_id === mc.id)).toHaveLength(1);
    mc.settings = { ...mc.settings, allow_change_answer: false };
    expect(errCode(() => submit(tokens[0]!, mc.id, { option_ids: [a!.id] }))).toBe("ANSWER_LOCKED");
  });

  it("combines results without names, and phones see them only after answering", () => {
    const sc = slideOf("scales");
    goto(sc.id);
    const st = slideOptions(d, sc.id);
    expect(state(tokens[0]!).results).toBeNull(); // not answered yet
    submit(tokens[0]!, sc.id, { ratings: Object.fromEntries(st.map((o) => [o.id, 5])) });
    submit(tokens[1]!, sc.id, { ratings: Object.fromEntries(st.map((o) => [o.id, 4])) });
    const live = call<LiveState>("liveState", { params: { id: session.id } });
    expect(live.response_count).toBe(2);
    expect(live.results?.type === "scales" && live.results.statements[0]!.average).toBe(4.5);
    const phone = state(tokens[0]!);
    expect(phone.results?.type).toBe("scales");
    const names = d.participants.map((p) => p.full_name);
    const json = JSON.stringify(live.results) + JSON.stringify(phone.results);
    expect(names.some((nm) => json.includes(nm))).toBe(false);
  });

  it("hidden results stay off phones until the presenter reveals them", () => {
    const sc = slideOf("scales");
    goto(sc.id);
    call("controlSession", { params: { id: session.id }, body: { action: "hide_results" } });
    submit(tokens[0]!, sc.id, { ratings: Object.fromEntries(slideOptions(d, sc.id).map((o) => [o.id, 3])) });
    expect(state(tokens[0]!).results).toBeNull();
    call("controlSession", { params: { id: session.id }, body: { action: "show_results" } });
    expect(state(tokens[0]!).results).not.toBeNull();
  });

  it("open ended with moderation: only approved answers reach the projector and phones", () => {
    const oe = slideOf("open_ended");
    oe.settings = { ...oe.settings, moderation: true };
    goto(oe.id);
    submit(tokens[0]!, oe.id, { text: "Great examples" });
    submit(tokens[1]!, oe.id, { text: "Too long" });
    const live = call<LiveState>("liveState", { params: { id: session.id } });
    expect(live.results?.type === "open_ended" && live.results.entries.length).toBe(2); // presenter sees all to moderate
    const first = d.responses.find((r) => r.answer.text === "Great examples")!;
    call("moderateResponse", { params: { id: first.id }, body: { moderation_status: "approved" } });
    const phone = state(tokens[0]!);
    expect(phone.results?.type === "open_ended" && phone.results.entries.map((e) => e.text)).toEqual([
      "Great examples",
    ]);
  });

  it("responders list names who answered and who has not (presenter laptop only)", () => {
    const wc = slideOf("word_cloud");
    goto(wc.id);
    state(tokens[0]!);
    state(tokens[1]!);
    submit(tokens[0]!, wc.id, { words: ["Useful"] });
    const r = call<{ responded: unknown[]; not_responded: { joined: boolean }[] }>("slideResponders", {
      params: { id: session.id, slideId: wc.id },
    });
    expect(r.responded).toHaveLength(1);
    expect(r.not_responded).toHaveLength(29);
    expect(r.not_responded[0]!.joined).toBe(true); // joined-but-silent listed first
  });

  it("reset clears a slide's answers", () => {
    const wc = slideOf("word_cloud");
    goto(wc.id);
    submit(tokens[0]!, wc.id, { words: ["Useful"] });
    call("controlSession", { params: { id: session.id }, body: { action: "reset_slide" } });
    expect(d.responses.filter((r) => r.slide_id === wc.id)).toHaveLength(0);
    expect(d.audit_log.some((a) => a.action === "slide.reset")).toBe(true);
  });

  it("an answer given through the join code shows on the WhatsApp link, one participation row", () => {
    const mc = slideOf("multiple_choice");
    goto(mc.id);
    const pp = d.program_participants.find((x) => x.access_token === tokens[4])!;
    const person = d.participants.find((p) => p.id === pp.participant_id)!;
    const joined = participantHandlers.join!(
      ctx({ body: { join_code: session.join_code, mobile: person.mobile, name: person.full_name } }),
    ) as { token: string };
    submit(joined.token, mc.id, { option_ids: [slideOptions(d, mc.id)[1]!.id] });
    const viaLink = state(pp.access_token);
    expect(viaLink.my_responses.map((r) => r.slide_id)).toContain(mc.id);
    expect(
      d.session_participations.filter((sp) => sp.session_id === session.id && sp.participant_id === person.id),
    ).toHaveLength(1);
  });
});

describe("Q&A", () => {
  it("ask, moderate, upvote; phones see only visible questions plus their own", () => {
    call("startSession", { params: { id: session.id } });
    const tpl = d.decks.find((x) => x.id === session.deck_id)!;
    const qna = deckHandlers.createSlide!(ctx({ params: { id: tpl.id }, body: { type: "qna" } })) as { id: string };
    const slide = d.slides.find((s) => s.id === qna.id)!;
    slide.settings = { ...slide.settings, moderation: true };
    goto(slide.id);
    const ask = (t: string, text: string) =>
      call<{ id: string; status: string }>("createQna", {
        params: { id: session.id },
        participant: auth(t),
        body: { slide_id: slide.id, text },
      });
    const q1 = ask(tokens[0]!, "How do I handle silence in meetings?");
    expect(q1.status).toBe("pending");
    expect((state(tokens[1]!).results as { questions: unknown[] }).questions).toHaveLength(0);
    expect((state(tokens[0]!).results as { questions: unknown[] }).questions).toHaveLength(1); // own pending question
    call("moderateQna", { params: { id: q1.id }, body: { status: "visible" } });
    const up = call<{ upvote_count: number; upvoted_by_me: boolean }>("upvoteQna", {
      params: { id: q1.id },
      participant: auth(tokens[1]!),
    });
    expect(up).toEqual({ question_id: q1.id, upvote_count: 1, upvoted_by_me: true });
    const again = call<{ upvote_count: number }>("upvoteQna", { params: { id: q1.id }, participant: auth(tokens[1]!) });
    expect(again.upvote_count).toBe(0); // toggle
  });
});
