/**
 * Seed data for the mock backend. All companies and people are fictional.
 *  - 2 admin users (login shown on the login page in mock mode)
 *  - 2 companies, 3 trainers
 *  - 2 programs with 30 participants each
 *  - the three templates (Standard CBP Trainer Feedback, Communication Quiz, Pune Expo visitor feedback)
 *  - program 1 (upcoming): draft "Day 1 Feedback" and "Final Quiz" sessions
 *  - program 2 (completed): CLOSED feedback and quiz sessions with realistic responses
 */
import { seedDevTeam } from "./devteam";
import { buildEventForm, eventIdOf, highestQuestionId } from "./eventForm";
import { getSettings } from "@/lib/schemas";
import { cleanMobile } from "@/lib/rules/mobile";
import { competitionRanks, isSelectCorrect, quizPoints } from "@/lib/rules/scoring";
import { matchesAcceptedAnswer } from "@/lib/rules/text";
import { checkAnswer } from "./answers";
import { addPuneExpoTemplate } from "./puneExpoTemplate";
import {
  MOCK_SCHEMA_VERSION,
  type MockDb,
  type ParticipantRow,
  type ProgramParticipantRow,
  type SessionRow,
} from "./db";
import { addSlide, copyDeck, deckSlides, newAccessToken, newJoinCode, nowIso, prng, slideOptions, uuid } from "./util";

export const SEED_ADMIN = { email: "admin@mccia.test", password: "pulse-admin-1" };
export const SEED_PRESENTER = { email: "presenter@mccia.test", password: "pulse-present-1" };

const FIRST = [
  "Rahul",
  "Priya",
  "Amit",
  "Sneha",
  "Vikram",
  "Anjali",
  "Rohan",
  "Pooja",
  "Siddharth",
  "Neha",
  "Aditya",
  "Kavya",
  "Sanket",
  "Shruti",
  "Nikhil",
  "Ritu",
  "Omkar",
  "Aishwarya",
  "Tejas",
  "Manasi",
  "Kunal",
  "Divya",
  "Prasad",
  "Swati",
  "Harsh",
  "Gauri",
  "Yash",
  "Isha",
  "Ajinkya",
  "Mrunal",
  "Saurabh",
  "Ketaki",
  "Akash",
  "Rutuja",
  "Varun",
  "Sayali",
];
const LAST = [
  "Sharma",
  "Kulkarni",
  "Patil",
  "Deshpande",
  "Joshi",
  "Gokhale",
  "Jadhav",
  "Iyer",
  "Shinde",
  "Kapoor",
  "Mehta",
  "Pawar",
  "Bhosale",
  "Nair",
  "Chavan",
  "Rao",
  "Apte",
  "Gupta",
  "Kale",
  "More",
];
const DEPTS = ["Sales", "HR", "Production", "Quality", "Finance", "IT", "Purchase", "Customer Service"];
const DESIG = ["Executive", "Senior Executive", "Assistant Manager", "Manager", "Engineer", "Team Lead"];

function iso(date: string, time = "10:00:00") {
  return new Date(`${date}T${time}+05:30`).toISOString();
}
function addMs(isoStr: string, ms: number) {
  return new Date(new Date(isoStr).getTime() + ms).toISOString();
}

export function buildSeed(): MockDb {
  const rand = prng(20261212);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;
  const ts = nowIso();

  const d: MockDb = {
    schema_version: MOCK_SCHEMA_VERSION,
    seeded_at: ts,
    admin_users: [],
    admin_tokens: [],
    companies: [],
    trainers: [],
    programs: [],
    program_trainers: [],
    participants: [],
    program_participants: [],
    revoked_access_tokens: [],
    join_tokens: [],
    decks: [],
    slides: [],
    slide_options: [],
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

  // ---------- admin users ----------
  const adminId = uuid();
  d.admin_users.push(
    {
      id: adminId,
      name: "CBP Admin",
      email: SEED_ADMIN.email,
      role: "super_admin",
      is_active: true,
      password_hash: `plain:${SEED_ADMIN.password}`,
      created_at: ts,
    },
    {
      id: uuid(),
      name: "Session Presenter",
      email: SEED_PRESENTER.email,
      role: "presenter",
      is_active: true,
      password_hash: `plain:${SEED_PRESENTER.password}`,
      created_at: ts,
    },
  );

  // ---------- companies ----------
  const abc = {
    id: uuid(),
    name: "ABC Pvt Ltd",
    industry: "Manufacturing",
    city: "Pune",
    contact_name: "Meera Kulkarni",
    contact_email: "hr@abc-pvt.test",
    contact_phone: "9822000001",
    logo_url: null,
    created_at: ts,
  };
  const sahyadri = {
    id: uuid(),
    name: "Sahyadri Auto Components Ltd",
    industry: "Automotive",
    city: "Chakan",
    contact_name: "Anil Bhosale",
    contact_email: "training@sahyadri-auto.test",
    contact_phone: "9822000002",
    logo_url: null,
    created_at: ts,
  };
  d.companies.push(abc, sahyadri);

  // ---------- trainers ----------
  const t1 = {
    id: uuid(),
    name: "Dr. Kavita Rane",
    email: "kavita.rane@trainers.test",
    phone: "9890000011",
    organisation: "Rane Learning Studio",
    expertise: ["Communication", "Presentation skills"],
    created_at: ts,
  };
  const t2 = {
    id: uuid(),
    name: "Sameer Wagh",
    email: "sameer.wagh@trainers.test",
    phone: "9890000012",
    organisation: "Independent",
    expertise: ["Leadership", "Team management"],
    created_at: ts,
  };
  const t3 = {
    id: uuid(),
    name: "Farah Sayed",
    email: "farah.sayed@trainers.test",
    phone: "9890000013",
    organisation: "ClearPath Consulting",
    expertise: ["Negotiation", "Customer service"],
    created_at: ts,
  };
  d.trainers.push(t1, t2, t3);

  // ---------- templates ----------
  const feedbackTpl = {
    id: uuid(),
    title: "Standard CBP Trainer Feedback",
    description: "Self-paced feedback form sent after each session.",
    is_template: true,
    template_category: "feedback" as const,
    default_pace_mode: "audience" as const,
    source_deck_id: null,
    theme: { name: "light" as const, show_client_logo: true },
    created_by: adminId,
    created_at: ts,
    updated_at: ts,
  };
  d.decks.push(feedbackTpl);
  // Five questions, one per phone screen. The first three are answered with a single tap, so the form moves on by itself.
  addSlide(d, feedbackTpl.id, {
    type: "scales",
    title: "How would you rate this session overall?",
    settings: {
      min: 1,
      max: 5,
      min_label: "Poor",
      max_label: "Excellent",
      required: true,
      report_role: "trainer_rating",
    },
    options: [{ label: "Overall satisfaction", kind: "statement" }],
  });
  addSlide(d, feedbackTpl.id, {
    type: "scales",
    title: "How would you rate the trainer's knowledge and delivery?",
    settings: {
      min: 1,
      max: 5,
      min_label: "Poor",
      max_label: "Excellent",
      required: true,
      report_role: "trainer_rating",
    },
    options: [{ label: "Trainer's knowledge and delivery", kind: "statement" }],
  });
  addSlide(d, feedbackTpl.id, {
    type: "scales",
    title: "How likely are you to recommend this program to a colleague?",
    settings: {
      min: 0,
      max: 10,
      min_label: "Not at all likely",
      max_label: "Extremely likely",
      required: true,
      report_role: "nps",
    },
    options: [{ label: "Likelihood to recommend", kind: "statement" }],
  });
  addSlide(d, feedbackTpl.id, {
    type: "multiple_choice",
    title: "Which topics would you like in future programs?",
    settings: { multi_select: true, chart_type: "bars" },
    options: [
      "Presentation skills",
      "Negotiation",
      "Time management",
      "Team leadership",
      "Customer service",
      "Business writing",
      "Excel and data skills",
    ].map((label) => ({ label })),
  });
  addSlide(d, feedbackTpl.id, { type: "open_ended", title: "What could be improved?" });

  const quizTpl = {
    id: uuid(),
    title: "Quiz template: Effective Communication",
    description: "Presenter-paced quiz with leaderboards.",
    is_template: true,
    template_category: "quiz" as const,
    default_pace_mode: "presenter" as const,
    source_deck_id: null,
    theme: { name: "navy" as const, show_client_logo: true },
    created_by: adminId,
    created_at: ts,
    updated_at: ts,
  };
  d.decks.push(quizTpl);
  const q = (title: string, answers: [string, boolean][], notes?: string) =>
    addSlide(d, quizTpl.id, {
      type: "quiz_select",
      title,
      time_limit_sec: 20,
      speaker_notes: notes ?? null,
      options: answers.map(([label, is_correct]) => ({ label, is_correct })),
    });
  addSlide(d, quizTpl.id, { type: "join_instructions" });
  q(
    "Which of these is a sign of active listening?",
    [
      ["Paraphrasing what the speaker said", true],
      ["Planning your reply while they speak", false],
      ["Checking your phone briefly", false],
      ["Finishing their sentences", false],
    ],
    "Link back to the listening exercise from the morning.",
  );
  q("What is the best first step when giving feedback to a colleague?", [
    ["Describe the specific behaviour you saw", true],
    ["Start with your opinion of them", false],
    ["Compare them with others", false],
    ["Send it by email only", false],
  ]);
  addSlide(d, quizTpl.id, { type: "leaderboard" });
  q("Which of these is an open question?", [
    ["What challenges did you face this week?", true],
    ["Did you finish the report?", false],
    ["Is the meeting at 3?", false],
    ["Are you happy with the result?", false],
  ]);
  q("Which of these is one of the 7 Cs of communication?", [
    ["Clarity", true],
    ["Complexity", false],
    ["Charisma", false],
    ["Caution", false],
  ]);
  addSlide(d, quizTpl.id, { type: "leaderboard" });
  q(
    "Which TWO help most in a difficult conversation?",
    [
      ["Stay calm and listen", true],
      ["Focus on the issue, not the person", true],
      ["Raise your voice to be heard", false],
      ["Avoid the topic", false],
    ],
    "Two correct answers: participants must pick both.",
  );
  addSlide(d, quizTpl.id, {
    type: "quiz_type_answer",
    title: "Nodding and eye contact are examples of ____ communication.",
    time_limit_sec: 30,
    options: ["non-verbal", "nonverbal", "non verbal", "body language"].map((label) => ({
      label,
      kind: "accepted_answer" as const,
    })),
  });
  addSlide(d, quizTpl.id, { type: "leaderboard", title: "Final leaderboard", settings: { is_final: true } });

  // ---------- programs and participants ----------
  const usedMobiles = new Set<string>();
  const newMobile = () => {
    for (;;) {
      const m = cleanMobile(`9${String(Math.floor(rand() * 1e9)).padStart(9, "0")}`)!;
      if (!usedMobiles.has(m)) {
        usedMobiles.add(m);
        return m;
      }
    }
  };
  const usedNames = new Set<string>();
  const newName = () => {
    for (;;) {
      const n = `${pick(FIRST)} ${pick(LAST)}`;
      if (!usedNames.has(n)) {
        usedNames.add(n);
        return n;
      }
    }
  };

  function makeProgram(opts: {
    title: string;
    companyId: string;
    start: string;
    end: string;
    status: "scheduled" | "completed";
    trainers: { id: string; role: "lead" | "co_trainer" }[];
    extId: string;
    regPrefix: string;
    empPrefix: string;
    sent: number;
  }) {
    const p = {
      id: uuid(),
      external_program_id: opts.extId,
      title: opts.title,
      company_id: opts.companyId,
      start_date: opts.start,
      end_date: opts.end,
      venue: "MCCIA Trade Tower, Senapati Bapat Road, Pune",
      delivery_mode: "in_person" as const,
      status: opts.status,
      show_client_logo: true,
      created_by: adminId,
      created_at: ts,
    };
    d.programs.push(p);
    for (const t of opts.trainers) d.program_trainers.push({ program_id: p.id, trainer_id: t.id, role: t.role });
    const expiry = new Date(new Date(`${opts.end}T23:59:59+05:30`).getTime() + 30 * 864e5).toISOString();
    const enrolments: { participant: ParticipantRow; pp: ProgramParticipantRow }[] = [];
    for (let i = 0; i < 30; i++) {
      const full_name = newName();
      const participant: ParticipantRow = {
        id: uuid(),
        external_participant_id: null,
        full_name,
        mobile: newMobile(),
        email: `${full_name.toLowerCase().replace(/[^a-z]+/g, ".")}@${opts.companyId === abc.id ? "abc-pvt" : "sahyadri-auto"}.test`,
        company_id: opts.companyId,
        employee_code: `${opts.empPrefix}${String(1001 + i)}`,
        department: pick(DEPTS),
        designation: pick(DESIG),
        source: "registration",
        created_at: ts,
      };
      d.participants.push(participant);
      const pp: ProgramParticipantRow = {
        id: uuid(),
        program_id: p.id,
        participant_id: participant.id,
        external_registration_id: `${opts.regPrefix}-${String(i + 1).padStart(3, "0")}`,
        enrolment_source: "registration",
        access_token: newAccessToken(),
        token_expires_at: expiry,
        token_revoked_at: null,
        link_sent_at: i < opts.sent ? ts : null,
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
      enrolments.push({ participant, pp });
    }
    return { program: p, enrolments };
  }

  const p1 = makeProgram({
    title: "Effective Communication",
    companyId: abc.id,
    start: "2026-12-12",
    end: "2026-12-13",
    status: "scheduled",
    trainers: [{ id: t1.id, role: "lead" }],
    extId: "2868", // the MCCIA event id (digits): the number in emailed feedback links
    regPrefix: "REG-118",
    empPrefix: "ABC",
    sent: 25,
  });
  const p2 = makeProgram({
    title: "Leadership Essentials for First-Time Managers",
    companyId: sahyadri.id,
    start: "2026-11-16",
    end: "2026-11-17",
    status: "completed",
    trainers: [
      { id: t2.id, role: "lead" },
      { id: t3.id, role: "co_trainer" },
    ],
    extId: "2871",
    regPrefix: "REG-104",
    empPrefix: "SAC",
    sent: 30,
  });

  function makeSession(
    programId: string,
    templateId: string,
    title: string,
    pace: "presenter" | "audience",
    extra: Partial<SessionRow> = {},
  ): SessionRow {
    const deck = copyDeck(d, templateId, { title, created_by: adminId });
    const s: SessionRow = {
      id: uuid(),
      program_id: programId,
      deck_id: deck.id,
      source_template_id: templateId,
      title,
      join_code: newJoinCode(d, rand),
      pace_mode: pace,
      status: "draft",
      current_slide_id: null,
      results_hidden: false,
      allow_walkins: false,
      show_join_strip: true,
      opens_at: null,
      closes_at: null,
      started_at: null,
      ended_at: null,
      created_by: adminId,
      created_at: ts,
      version: 1,
      ...extra,
    };
    d.sessions.push(s);
    return s;
  }

  makeSession(p1.program.id, feedbackTpl.id, "Day 1 Feedback", "audience");
  makeSession(p1.program.id, quizTpl.id, "Final Quiz", "presenter", { allow_walkins: true });

  // ---------- program 2: closed sessions with responses ----------
  const fbStart = iso("2026-11-17", "16:45:00");
  const fb = makeSession(p2.program.id, feedbackTpl.id, "Day 2 Feedback", "audience", {
    status: "closed",
    started_at: fbStart,
    ended_at: iso("2026-11-19", "18:00:00"),
    opens_at: fbStart,
    closes_at: iso("2026-11-19", "18:00:00"),
  });
  const quizStart = iso("2026-11-17", "16:00:00");
  const qz = makeSession(p2.program.id, quizTpl.id, "Final Quiz", "presenter", {
    status: "closed",
    started_at: quizStart,
    ended_at: iso("2026-11-17", "16:30:00"),
    allow_walkins: true,
  });

  // mark every program-2 link as opened
  for (const { pp } of p2.enrolments) pp.first_opened_at = addMs(fbStart, -3600_000);

  // a walk-in who came through the join code for the quiz
  const walkin: ParticipantRow = {
    id: uuid(),
    external_participant_id: null,
    full_name: "Ganesh Lokhande",
    mobile: newMobile(),
    email: null,
    company_id: sahyadri.id,
    employee_code: null,
    department: null,
    designation: null,
    source: "walk_in",
    created_at: quizStart,
  };
  d.participants.push(walkin);
  const walkinPp: ProgramParticipantRow = {
    id: uuid(),
    program_id: p2.program.id,
    participant_id: walkin.id,
    external_registration_id: null,
    enrolment_source: "walk_in",
    access_token: newAccessToken(),
    token_expires_at: p2.enrolments[0]!.pp.token_expires_at,
    token_revoked_at: null,
    link_sent_at: null,
    first_opened_at: null,
    wrong_person_reported_at: null,
    join_code_used_at: quizStart,
    needs_review: false,
    review_reason: null,
    linked_into_id: null,
    linked_at: null,
    linked_by: null,
    created_at: quizStart,
  };
  d.program_participants.push(walkinPp);
  d.join_tokens.push({
    id: uuid(),
    token: newAccessToken(),
    program_participant_id: walkinPp.id,
    session_id: qz.id,
    name_entered: walkin.full_name,
    mobile_entered: walkin.mobile,
    match_method: "walk_in",
    ip: null,
    user_agent: "seed",
    expires_at: walkinPp.token_expires_at!,
    revoked_at: null,
    created_at: quizStart,
  });

  function addResponse(
    sessionId: string,
    slideId: string,
    participantId: string,
    answer: unknown,
    at: string,
    quiz?: { correct: boolean; points: number; ms: number },
  ) {
    const slide = d.slides.find((s) => s.id === slideId)!;
    const check = checkAnswer(slide, slideOptions(d, slideId), answer);
    if (!check.ok) throw new Error(`Seed answer invalid for "${slide.title}": ${check.message}`);
    const id = uuid();
    d.responses.push({
      id,
      session_id: sessionId,
      slide_id: slideId,
      participant_id: participantId,
      answer: check.answer,
      is_correct: quiz ? quiz.correct : null,
      points_awarded: quiz ? quiz.points : null,
      response_time_ms: quiz ? quiz.ms : null,
      moderation_status: null,
      client_submission_id: null,
      submitted_at: at,
      updated_at: at,
    });
    for (const it of check.items) d.response_items.push({ id: uuid(), response_id: id, ...it });
  }

  // feedback responses: 26 of 30 answered, 24 completed
  const useful = [
    "Role plays on giving feedback",
    "The listening exercise",
    "Real examples from the shop floor",
    "Delegation framework",
    "Group discussion on conflicts",
    "Practical tips I can use tomorrow",
    "Case study on team targets",
    "One-on-one meeting checklist",
  ];
  const improve = [
    "More time for practice",
    "Session started late",
    "AC was too cold",
    "Share slides after the session",
    "Fewer theory slides",
    "More examples from manufacturing",
    "Longer lunch break",
    "Nothing, it was great",
  ];
  const words = [
    "Insightful",
    "Practical",
    "Engaging",
    "Useful",
    "Interactive",
    "Inspiring",
    "practical",
    "Long",
    "Excellent",
  ];
  const fbSlides = deckSlides(d, fb.deck_id);
  const responders = p2.enrolments.slice(0, 26);
  responders.forEach(({ participant }, idx) => {
    const base = addMs(fbStart, idx * 97_000);
    const joinedAt = base;
    let at = base;
    let lastSlide: string | null = null;
    for (const slide of fbSlides) {
      at = addMs(at, 20_000 + Math.floor(rand() * 40_000));
      const opts = slideOptions(d, slide.id);
      let answer: unknown;
      if (slide.type === "scales") {
        const s = getSettings("scales", slide.settings);
        answer = {
          ratings: Object.fromEntries(
            opts.map((o) => {
              const hi = s.max === 10 ? [7, 8, 9, 9, 10, 10, 6, 8] : [4, 4, 5, 5, 3, 4, 5, 4];
              let v = pick(hi);
              if (o.label === "Venue and arrangements") v = pick([3, 3, 4, 4, 5]);
              if (o.label === "Time management") v = pick([3, 4, 4, 4, 5]);
              return [o.id, v];
            }),
          ),
        };
      } else if (slide.type === "open_ended") {
        if (rand() < 0.15) continue; // optional, some skip
        answer = { text: slide.title.includes("useful") ? pick(useful) : pick(improve) };
      } else if (slide.type === "multiple_choice") {
        const chosen = opts.filter(() => rand() < 0.35).map((o) => o.id);
        answer = { option_ids: chosen.length ? chosen : [opts[0]!.id] };
      } else if (slide.type === "word_cloud") {
        answer = { words: [pick(words)] };
      } else continue;
      addResponse(fb.id, slide.id, participant.id, answer, at);
      lastSlide = slide.id;
    }
    d.session_participations.push({
      id: uuid(),
      session_id: fb.id,
      participant_id: participant.id,
      joined_at: joinedAt,
      last_seen_at: at,
      last_slide_id: lastSlide,
      completed_at: idx < 24 ? at : null,
      join_source: "whatsapp_link",
      join_code_used_at: null,
      user_agent: "Mozilla/5.0 (Linux; Android 12) WhatsApp",
    });
  });
  // two people opened feedback but did not answer
  for (const { participant } of p2.enrolments.slice(26, 28)) {
    d.session_participations.push({
      id: uuid(),
      session_id: fb.id,
      participant_id: participant.id,
      joined_at: addMs(fbStart, 3_600_000),
      last_seen_at: addMs(fbStart, 3_620_000),
      last_slide_id: fbSlides[0]!.id,
      completed_at: null,
      join_source: "whatsapp_link",
      join_code_used_at: null,
      user_agent: "seed",
    });
  }

  // quiz responses: 27 registered players + the walk-in; one registered player used the join code
  const qzSlides = deckSlides(d, qz.deck_id);
  // Shared office number: two registered colleagues (enrolments 10 and 11) share one mobile. Someone joined the
  // quiz with that number and typed a name that matches neither, so they became a walk-in flagged "needs review".
  // In reality they are enrolment 11 (who never used their own link for the quiz). Admins link them in Phase 2.
  const sharedA = p2.enrolments[10]!;
  const sharedB = p2.enrolments[11]!;
  sharedB.participant.mobile = sharedA.participant.mobile;
  const flagged: ParticipantRow = {
    id: uuid(),
    external_participant_id: null,
    full_name: `Sonali ${sharedB.participant.full_name.split(" ").at(-1)}`,
    mobile: sharedA.participant.mobile,
    email: null,
    company_id: sahyadri.id,
    employee_code: null,
    department: null,
    designation: null,
    source: "walk_in",
    created_at: quizStart,
  };
  d.participants.push(flagged);
  const flaggedPp: ProgramParticipantRow = {
    ...walkinPp,
    id: uuid(),
    participant_id: flagged.id,
    access_token: newAccessToken(),
    needs_review: true,
    review_reason: "shared_mobile_unclear",
  };
  d.program_participants.push(flaggedPp);
  d.join_tokens.push({
    id: uuid(),
    token: newAccessToken(),
    program_participant_id: flaggedPp.id,
    session_id: qz.id,
    name_entered: flagged.full_name,
    mobile_entered: `+91 ${flagged.mobile}`,
    match_method: "needs_review",
    ip: null,
    user_agent: "seed",
    expires_at: flaggedPp.token_expires_at!,
    revoked_at: null,
    created_at: quizStart,
  });

  const players = [
    ...p2.enrolments
      .slice(0, 27)
      .filter((e) => e !== sharedB)
      .map((e) => e.participant),
    walkin,
    flagged,
  ];
  const viaCode = new Set([walkin.id, flagged.id]);
  const joinCodeUser = p2.enrolments[5]!;
  joinCodeUser.pp.join_code_used_at = quizStart;
  let clock = addMs(quizStart, 120_000);
  for (const pl of players) {
    d.session_participations.push({
      id: uuid(),
      session_id: qz.id,
      participant_id: pl.id,
      joined_at: quizStart,
      last_seen_at: qz.ended_at!,
      last_slide_id: null,
      completed_at: null,
      join_source: viaCode.has(pl.id) || pl.id === joinCodeUser.participant.id ? "join_code" : "whatsapp_link",
      join_code_used_at: viaCode.has(pl.id) || pl.id === joinCodeUser.participant.id ? quizStart : null,
      user_agent: "seed",
    });
  }
  for (const slide of qzSlides) {
    clock = addMs(clock, 45_000);
    const state = {
      session_id: qz.id,
      slide_id: slide.id,
      results_visible: true,
      voting_locked: false,
      quiz_started_at: null as string | null,
      quiz_ends_at: null as string | null,
    };
    if (slide.type === "quiz_select" || slide.type === "quiz_type_answer") {
      const limit = slide.time_limit_sec ?? 20;
      state.quiz_started_at = clock;
      state.quiz_ends_at = addMs(clock, limit * 1000);
      const opts = slideOptions(d, slide.id);
      const s = getSettings(slide.type, slide.settings);
      for (const pl of players) {
        if (rand() < 0.06) continue; // missed it
        const ms = 1500 + Math.floor(rand() * (limit * 1000 - 2000));
        const wantCorrect = rand() < 0.68;
        let answer: unknown;
        let correct: boolean;
        if (slide.type === "quiz_select") {
          const right = opts.filter((o) => o.is_correct).map((o) => o.id);
          const wrong = opts.filter((o) => !o.is_correct).map((o) => o.id);
          const chosen = wantCorrect ? right : right.length > 1 ? [right[0]!, pick(wrong)] : [pick(wrong)];
          answer = { option_ids: chosen };
          correct = isSelectCorrect(chosen, right);
        } else {
          const text = wantCorrect
            ? pick(["Non-verbal", "nonverbal", "Body language", "non verbal"])
            : pick(["verbal", "visual", "formal"]);
          answer = { text };
          correct = matchesAcceptedAnswer(
            text,
            opts.map((o) => o.label),
          );
        }
        const points = quizPoints({
          isCorrect: correct,
          responseTimeMs: ms,
          timeLimitSec: limit,
          pointsEnabled: s.points_enabled,
          speedBonus: s.speed_bonus,
        });
        addResponse(qz.id, slide.id, pl.id, answer, addMs(clock, ms), { correct, points, ms });
      }
      clock = state.quiz_ends_at;
    }
    d.session_slide_state.push(state);
  }
  // sanity: leaderboard can be computed
  competitionRanks(
    players.map((p) => ({
      id: p.id,
      points: d.responses
        .filter((r) => r.participant_id === p.id && r.session_id === qz.id)
        .reduce((t, r) => t + (r.points_awarded ?? 0), 0),
    })),
  );

  // The emailed feedback form for each event, published from the feedback template, and the Development Team stand-in.
  for (const program of d.programs) {
    const eventId = eventIdOf(program);
    if (eventId) {
      const form = buildEventForm(d, program, feedbackTpl, eventId);
      d.event_feedback_forms.push({ ...form, program_id: program.id, highest_question_id: highestQuestionId(form) });
    }
  }
  seedDevTeam(d);

  // one wrong-person report in program 1 for the admin to see
  p1.enrolments[7]!.pp.wrong_person_reported_at = ts;
  d.audit_log.push({
    id: uuid(),
    actor_type: "participant",
    actor_id: p1.enrolments[7]!.participant.id,
    action: "participant.report_wrong_person",
    entity_type: "program_participant",
    entity_id: p1.enrolments[7]!.pp.id,
    details: { note: "Seeded example" },
    created_at: ts,
  });

  // Added last, so the ids of everything above stay as they were (the generated docs and SQL use them in order).
  addPuneExpoTemplate(d, adminId, ts);

  return d;
}
