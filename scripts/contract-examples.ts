/**
 * Hand-written examples for endpoints whose mock arrives in a later phase.
 * Every example is validated against its Zod schema by scripts/generate-docs.ts, so they cannot drift.
 * Built from seed data (real slide ids and shapes) where possible.
 */
import type { MockDb } from "../src/mock/db";
import { deckSlides, slideOptions } from "../src/mock/util";
import { toSession, toSlide } from "../src/mock/views";

const T0 = "2026-12-13T10:30:00.000Z";
const plus = (ms: number) => new Date(Date.parse(T0) + ms).toISOString();

export interface ExampleSet {
  request?: unknown;
  response?: unknown;
}

export function laterPhaseExamples(d: MockDb): Record<string, ExampleSet> {
  const program = d.programs.find((p) => p.title === "Effective Communication")!;
  const quizSessionRow = d.sessions.find((s) => s.program_id === program.id && s.title === "Final Quiz")!;
  const quizSession = {
    ...toSession(d, quizSessionRow),
    status: "live" as const,
    started_at: T0,
    participant_count: 27,
  };
  const quizSlides = deckSlides(d, quizSessionRow.deck_id);
  const q1 = quizSlides.find((s) => s.type === "quiz_select")!;
  const q2 = quizSlides.filter((s) => s.type === "quiz_select")[1]!;
  const q1opts = slideOptions(d, q1.id);
  const feedbackTpl = d.decks.find((x) => x.is_template && x.template_category === "feedback")!;
  const fbSlides = deckSlides(d, feedbackTpl.id);
  const scales = fbSlides[0]!;
  const scaleOpts = slideOptions(d, scales.id);
  const person = d.participants.find(
    (p) => p.id === d.program_participants.find((pp) => pp.program_id === program.id)!.participant_id,
  )!;
  const first = person.full_name.split(" ")[0]!;

  const phoneSlide = (s: typeof q1) => ({
    id: s.id,
    position: s.position,
    type: s.type,
    title: s.title,
    description: s.description,
    image_url: s.image_url,
    layout: s.layout,
    settings: s.settings,
    time_limit_sec: s.time_limit_sec,
    options: slideOptions(d, s.id)
      .filter((o) => o.kind !== "accepted_answer")
      .map(({ id, position, label, image_url, kind, meta }) => ({ id, position, label, image_url, kind, meta })),
  });

  const runningState = {
    slide_id: q1.id,
    results_visible: false,
    voting_locked: false,
    quiz_started_at: plus(0),
    quiz_ends_at: plus(20_000),
    quiz_status: "running" as const,
  };

  return {
    createSession: {
      request: {
        title: "Final Quiz",
        template_deck_id: d.decks.find((x) => x.is_template && x.template_category === "quiz")!.id,
        pace_mode: "presenter",
        allow_walkins: true,
        results_hidden: false,
      },
      response: { ...toSession(d, quizSessionRow) },
    },
    startSession: { response: quizSession },
    controlSession: {
      request: { action: "start_quiz", slide_id: q1.id },
    },
    liveState: {
      response: {
        server_now: plus(6_200),
        version: 42,
        session: { ...quizSession, current_slide_id: q1.id },
        current_slide: toSlide(d, q1),
        current_slide_index: q1.position,
        next_slide: toSlide(d, q2),
        slide_state: runningState,
        expected_count: 30,
        joined_count: 27,
        online_count: 26,
        response_count: 19,
        results: {
          type: "quiz_select",
          slide_id: q1.id,
          total_responses: 19,
          options: q1opts.map((o, i) => ({
            option_id: o.id,
            label: o.label,
            count: [12, 4, 2, 1][i] ?? 0,
            percent: Math.round((([12, 4, 2, 1][i] ?? 0) / 19) * 1000) / 10,
            is_correct: null,
          })),
        },
      },
    },
    participantState: {
      response: {
        server_now: plus(6_200),
        version: 42,
        session: {
          id: quizSession.id,
          title: quizSession.title,
          pace_mode: "presenter",
          status: "live",
          opens_at: null,
          closes_at: null,
          is_open: true,
        },
        participant: {
          id: person.id,
          first_name: first,
          display_name: `${first} ${person.full_name.split(" ").at(-1)![0]}.`,
        },
        join_source: "whatsapp_link",
        current_slide: phoneSlide(q1),
        slide_state: runningState,
        slides: null,
        last_slide_id: null,
        completed_at: null,
        my_responses: [],
        results: null,
        quiz_outcome: null,
        my_score: { points: 0, rank: null, total_players: 27 },
      },
    },
    submitResponse: {
      request: {
        slide_id: scales.id,
        answer: { ratings: Object.fromEntries(scaleOpts.map((o, i) => [o.id, [5, 4, 4, 5, 3, 4, 4][i] ?? 4])) },
        client_submission_id: "c0f3a9d2-7b1e-4a8a-9f1b-2c5d8e7a1b33",
      },
      response: {
        response: {
          slide_id: scales.id,
          answer: { ratings: Object.fromEntries(scaleOpts.map((o, i) => [o.id, [5, 4, 4, 5, 3, 4, 4][i] ?? 4])) },
          submitted_at: plus(2_000),
          updated_at: plus(2_000),
          moderation_status: null,
        },
        accepted: true,
        replayed: false,
      },
    },
    myScore: {
      response: {
        session_id: quizSession.id,
        points: 3410,
        rank: 4,
        total_players: 27,
        correct_count: 4,
        question_count: 6,
      },
    },
    leaderboard: {
      response: {
        session_id: quizSession.id,
        total_players: 27,
        quiz_slides_counted: 2,
        entries: [
          {
            rank: 1,
            participant_id: person.id,
            display_name: `${first} ${person.full_name.split(" ").at(-1)![0]}.`,
            points: 1912,
            correct_count: 2,
          },
          { rank: 2, participant_id: d.participants[1]!.id, display_name: "Priya K.", points: 1840, correct_count: 2 },
          { rank: 2, participant_id: d.participants[2]!.id, display_name: "Amit P.", points: 1840, correct_count: 2 },
          { rank: 4, participant_id: d.participants[3]!.id, display_name: "Sneha D.", points: 913, correct_count: 1 },
        ],
      },
    },
    createSlide: { request: { type: "multiple_choice", position: 3 } },
    updateSlide: {
      request: {
        title: "Which topics would you like in future programs?",
        settings: { multi_select: true, chart_type: "bars" },
        options: [{ label: "Presentation skills" }, { label: "Negotiation" }, { label: "Time management" }],
      },
    },
    reorderSlides: { request: { slide_ids: fbSlides.map((s) => s.id).reverse() } },
    createQna: { request: { slide_id: fbSlides[1]!.id, text: "How do I give feedback to my manager?" } },
    moderateQna: { request: { status: "answered" } },
  };
}
