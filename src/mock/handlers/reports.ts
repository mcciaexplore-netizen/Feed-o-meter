/**
 * Reports (phase 5): session, program, trainer and company. This is the page that answers the original problem:
 * every answer is shown against the right participant (name, company, mobile). The trainer report never has names.
 * The real backend builds the same shapes with SQL over responses + response_items (see DATABASE-SCHEMA.md).
 */
import type { EndpointId } from "@/lib/contract/endpoints";
import {
  getSettings,
  isInteractiveType,
  isQuizType,
  type CompanyReport,
  type ProgramReport,
  type ReportParticipant,
  type SessionReport,
  type TrainerReport,
} from "@/lib/schemas";
import { answerText } from "@/lib/rules/answerText";
import { competitionRanks } from "@/lib/rules/scoring";
import type {
  MockDb,
  ProgramParticipantRow,
  ProgramRow,
  ResponseRow,
  SessionRow,
  SlideOptionRow,
  SlideRow,
} from "../db";
import { MockError } from "../http";
import { computeLeaderboard, computeResults } from "../results";
import { audit, deckSlides, newAccessToken, nowIso, slideOptions, uuid } from "../util";
import { average, toProgram, toSession, toSlide, trainerRatingValues } from "../views";
import type { Handler } from "./admin";

function need<T>(x: T | undefined): T {
  if (x === undefined) throw new MockError("NOT_FOUND");
  return x;
}
const fraction = (n: number, of: number) => (of ? Math.round((n / of) * 1000) / 1000 : null);

/** Enrolled people of a program: registered people and walk-ins, not revoked, not merged into someone else. */
function activeEnrolments(d: MockDb, programId: string) {
  return d.program_participants.filter(
    (pp) => pp.program_id === programId && !pp.token_revoked_at && !pp.linked_into_id,
  );
}

function reportParticipant(d: MockDb, pp: ProgramParticipantRow): ReportParticipant {
  const p = d.participants.find((x) => x.id === pp.participant_id)!;
  return {
    id: p.id,
    full_name: p.full_name,
    mobile: p.mobile,
    email: p.email,
    employee_code: p.employee_code,
    department: p.department,
    designation: p.designation,
    // for this program: a registered person who joined by the code as a walk-in shows as a walk-in
    source: pp.enrolment_source,
    company_name: d.companies.find((c) => c.id === p.company_id)?.name ?? null,
    registration_id: pp.external_registration_id,
  };
}

const hasQuiz = (d: MockDb, s: SessionRow) => deckSlides(d, s.deck_id).some((x) => isQuizType(x.type));

/** The answer as one readable line, the way it appears in the report table and the Excel export. */
export const answerDisplay = (slide: SlideRow, options: SlideOptionRow[], answer: Record<string, unknown>) =>
  answerText(slide.type, options, answer);

// ---------- shared summaries ----------

type Statement = { label: string; values: number[]; min: number; max: number };

/** Rating statements (scales slides) of some sessions, grouped by their label. `only` limits to one report role. */
function statementGroups(d: MockDb, sessionIds: Set<string>, only?: "trainer_rating"): Statement[] {
  const byLabel = new Map<string, Statement>();
  const valuesByOption = new Map<string, number[]>();
  const responseSession = new Map<string, string>();
  for (const r of d.responses) if (sessionIds.has(r.session_id)) responseSession.set(r.id, r.session_id);
  for (const it of d.response_items) {
    if (it.value_number === null || it.slide_option_id === null || !responseSession.has(it.response_id)) continue;
    const list = valuesByOption.get(it.slide_option_id) ?? [];
    list.push(it.value_number);
    valuesByOption.set(it.slide_option_id, list);
  }
  for (const session of d.sessions.filter((s) => sessionIds.has(s.id)))
    for (const slide of deckSlides(d, session.deck_id)) {
      if (slide.type !== "scales") continue;
      const s = getSettings("scales", slide.settings);
      if (only && s.report_role !== only) continue;
      for (const o of slideOptions(d, slide.id).filter((x) => x.kind === "statement")) {
        const key = o.label.trim();
        const g = byLabel.get(key) ?? { label: key, values: [], min: s.min, max: s.max };
        g.values.push(...(valuesByOption.get(o.id) ?? []));
        byLabel.set(key, g);
      }
    }
  return [...byLabel.values()];
}

const summarise = (g: Statement) => ({
  label: g.label,
  average: average(g.values),
  count: g.values.length,
  min: g.min,
  max: g.max,
});

/** Share of promoters (9 to 10) minus share of detractors (0 to 6), from slides marked as the NPS question. */
function netPromoterScore(d: MockDb, sessionIds: Set<string>): number | null {
  const nps = new Set(
    d.slides
      .filter(
        (s) =>
          s.type === "scales" &&
          getSettings("scales", s.settings).report_role === "nps" &&
          d.sessions.some((x) => sessionIds.has(x.id) && x.deck_id === s.deck_id),
      )
      .map((s) => s.id),
  );
  if (!nps.size) return null;
  const sessionOf = new Set(sessionIds);
  const values: number[] = [];
  const responses = new Map(
    d.responses.filter((r) => nps.has(r.slide_id) && sessionOf.has(r.session_id)).map((r) => [r.id, r]),
  );
  for (const it of d.response_items)
    if (responses.has(it.response_id) && it.value_number !== null) values.push(it.value_number);
  if (!values.length) return null;
  const promoters = values.filter((v) => v >= 9).length;
  const detractors = values.filter((v) => v <= 6).length;
  return Math.round(((promoters - detractors) / values.length) * 1000) / 10;
}

function respondedInSessions(d: MockDb, sessionIds: Set<string>) {
  return new Set(d.responses.filter((r) => sessionIds.has(r.session_id)).map((r) => r.participant_id));
}

const feedbackSessionIds = (d: MockDb, programId: string) =>
  new Set(d.sessions.filter((s) => s.program_id === programId && !hasQuiz(d, s)).map((s) => s.id));

/** Per person: points, rank and correct answers in each quiz session of a program, and the totals across them. */
function programQuiz(d: MockDb, programId: string) {
  const sessions = d.sessions.filter((s) => s.program_id === programId && hasQuiz(d, s));
  const bySession = new Map(sessions.map((s) => [s.id, computeLeaderboard(d, s, Number.MAX_SAFE_INTEGER, true)]));
  const people = new Map<
    string,
    {
      by_session: Record<string, { points: number; rank: number | null; correct: number }>;
      total: number;
      correct: number;
      answered: number;
    }
  >();
  for (const s of sessions)
    for (const e of bySession.get(s.id)!.entries) {
      if (!e.participant_id) continue;
      const p = people.get(e.participant_id) ?? { by_session: {}, total: 0, correct: 0, answered: 0 };
      p.by_session[s.id] = { points: e.points, rank: e.rank, correct: e.correct_count };
      p.total += e.points;
      p.correct += e.correct_count;
      people.set(e.participant_id, p);
    }
  const quizSlideIds = new Set(
    sessions.flatMap((s) =>
      deckSlides(d, s.deck_id)
        .filter((x) => isQuizType(x.type))
        .map((x) => x.id),
    ),
  );
  const sessionIds = new Set(sessions.map((s) => s.id));
  for (const r of d.responses) {
    if (!sessionIds.has(r.session_id) || !quizSlideIds.has(r.slide_id)) continue;
    const p = people.get(r.participant_id);
    if (p) p.answered += 1;
  }
  return { sessions, people };
}

/** The trainer report: combined scores only, never participant names. Shared by the admin report and the trainer's own link. */
function buildTrainerReport(d: MockDb, trainerId: string): TrainerReport {
  const trainer = need(d.trainers.find((t) => t.id === trainerId));
  const links = d.program_trainers.filter((pt) => pt.trainer_id === trainer.id);
  const programs = links
    .map((l) => ({ link: l, program: d.programs.find((p) => p.id === l.program_id) }))
    .filter((x): x is { link: (typeof links)[number]; program: ProgramRow } => !!x.program)
    .sort((a, b) => a.program.start_date.localeCompare(b.program.start_date));
  const allSessions = new Set<string>();
  return {
    generated_at: nowIso(),
    trainer: { id: trainer.id, name: trainer.name, organisation: trainer.organisation },
    programs: programs.map(({ link, program }) => {
      const ids = new Set(d.sessions.filter((s) => s.program_id === program.id).map((s) => s.id));
      ids.forEach((id) => allSessions.add(id));
      const enrolled = activeEnrolments(d, program.id);
      const responded = [...respondedInSessions(d, feedbackSessionIds(d, program.id))].filter((id) =>
        enrolled.some((e) => e.participant_id === id),
      ).length;
      return {
        program_id: program.id,
        title: program.title,
        company_name: d.companies.find((c) => c.id === program.company_id)?.name ?? "",
        start_date: program.start_date,
        end_date: program.end_date,
        role: link.role,
        overall_score: average(trainerRatingValues(d, ids)),
        response_rate: fraction(responded, enrolled.length),
        statements: statementGroups(d, ids, "trainer_rating").map(summarise),
      };
    }),
    overall_average: average(trainerRatingValues(d, allSessions)),
  };
}

// ---------- handlers ----------

export const reportHandlers: Partial<Record<EndpointId, Handler>> = {
  sessionReport: ({ d, params }): SessionReport => {
    const session = need(d.sessions.find((x) => x.id === params.id));
    const programRow = need(d.programs.find((p) => p.id === session.program_id));
    const slides = deckSlides(d, session.deck_id).filter((s) => s.type !== "join_instructions");
    const slideIds = new Set(slides.map((s) => s.id));
    const quiz = hasQuiz(d, session);
    const board = quiz ? computeLeaderboard(d, session, Number.MAX_SAFE_INTEGER, true) : null;
    const optionsOf = new Map(slides.map((s) => [s.id, slideOptions(d, s.id)]));
    const slideOf = new Map(slides.map((s) => [s.id, s]));

    const responsesBy = new Map<string, ResponseRow[]>();
    for (const r of d.responses)
      if (r.session_id === session.id && slideIds.has(r.slide_id)) {
        const list = responsesBy.get(r.participant_id) ?? [];
        list.push(r);
        responsesBy.set(r.participant_id, list);
      }
    const qnaBy = new Set(d.qna_questions.filter((q) => q.session_id === session.id).map((q) => q.participant_id));
    const parts = new Map(
      d.session_participations.filter((sp) => sp.session_id === session.id).map((sp) => [sp.participant_id, sp]),
    );

    // everyone enrolled, plus anyone who took part (for example after their enrolment was revoked)
    const enrolments = activeEnrolments(d, session.program_id);
    const seen = new Set(enrolments.map((e) => e.participant_id));
    const extra = [...parts.keys(), ...responsesBy.keys()]
      .filter((id, i, all) => !seen.has(id) && all.indexOf(id) === i)
      .map((id) =>
        d.program_participants.find((pp) => pp.program_id === session.program_id && pp.participant_id === id),
      )
      .filter((pp): pp is ProgramParticipantRow => !!pp);
    const everyone = [...enrolments, ...extra];

    const order = new Map(slides.map((s, i) => [s.id, i]));
    const rows: SessionReport["rows"] = everyone.map((pp) => {
      const sp = parts.get(pp.participant_id) ?? null;
      const mine = (responsesBy.get(pp.participant_id) ?? []).sort(
        (a, b) => order.get(a.slide_id)! - order.get(b.slide_id)!,
      );
      const score = board?.entries.find((e) => e.participant_id === pp.participant_id) ?? null;
      return {
        participant: reportParticipant(d, pp),
        join_source: sp?.join_source ?? null,
        join_code_used: !!sp?.join_code_used_at,
        joined_at: sp?.joined_at ?? null,
        completed_at: sp?.completed_at ?? null,
        answers: mine.map((r) => ({
          slide_id: r.slide_id,
          answer: r.answer as SessionReport["rows"][number]["answers"][number]["answer"],
          display: answerDisplay(slideOf.get(r.slide_id)!, optionsOf.get(r.slide_id)!, r.answer),
          is_correct: r.is_correct,
          points_awarded: r.points_awarded,
          response_time_ms: r.response_time_ms,
          submitted_at: r.submitted_at,
          updated_at: r.updated_at,
        })),
        total_points: quiz ? (score?.points ?? 0) : null,
        rank: quiz ? (score?.rank ?? null) : null,
      };
    });
    rows.sort((a, b) => a.participant.full_name.localeCompare(b.participant.full_name));

    const tookPart = (id: string) => responsesBy.has(id) || qnaBy.has(id);
    const respondedCount = rows.filter((r) => tookPart(r.participant.id)).length;
    return {
      generated_at: nowIso(),
      session: toSession(d, session),
      program: toProgram(d, programRow),
      slides: slides.map((s) => ({
        slide: toSlide(d, s),
        results:
          isInteractiveType(s.type) || s.type === "leaderboard"
            ? computeResults(d, session, s, { kind: "presenter" })
            : null,
      })),
      rows,
      non_responders: everyone.filter((pp) => !tookPart(pp.participant_id)).map((pp) => reportParticipant(d, pp)),
      totals: {
        expected: enrolments.length,
        joined: parts.size,
        responded: respondedCount,
        completed: [...parts.values()].filter((p) => p.completed_at).length,
        response_rate: fraction(respondedCount, enrolments.length),
        walkins: rows.filter((r) => r.participant.source === "walk_in").length,
        join_code_entries: rows.filter((r) => r.join_code_used).length,
      },
      leaderboard: board,
    };
  },

  programReport: ({ d, params }): ProgramReport => {
    const programRow = need(d.programs.find((p) => p.id === params.id));
    const enrolments = activeEnrolments(d, programRow.id);
    const feedbackIds = feedbackSessionIds(d, programRow.id);
    const allIds = new Set(d.sessions.filter((s) => s.program_id === programRow.id).map((s) => s.id));
    const responded = respondedInSessions(d, feedbackIds);
    const rated = [...responded].filter((id) => enrolments.some((e) => e.participant_id === id)).length;

    const quiz = programQuiz(d, programRow.id);
    const quizRows = [...quiz.people.entries()].map(([participantId, p]) => ({ participantId, ...p }));
    const ranked = competitionRanks(quizRows.map((r) => ({ ...r, points: r.total })));
    const quizSlides = quiz.sessions.flatMap((s) =>
      deckSlides(d, s.deck_id)
        .filter((x) => isQuizType(x.type))
        .map((slide) => ({ session: s, slide })),
    );

    return {
      generated_at: nowIso(),
      program: toProgram(d, programRow),
      feedback: {
        statements: statementGroups(d, allIds).map(summarise),
        overall_score: average(trainerRatingValues(d, allIds)),
        nps: netPromoterScore(d, allIds),
        response_rate: fraction(rated, enrolments.length),
        responded: rated,
        expected: enrolments.length,
      },
      quiz: {
        sessions: quiz.sessions.map((s) => ({
          session_id: s.id,
          title: s.title,
          question_count: deckSlides(d, s.deck_id).filter((x) => isQuizType(x.type)).length,
        })),
        participants: ranked
          .map((r) => {
            const pp = d.program_participants.find(
              (x) => x.program_id === programRow.id && x.participant_id === r.participantId,
            );
            return {
              participant: reportParticipant(d, pp!),
              by_session: r.by_session,
              total_points: r.total,
              program_rank: r.rank,
              accuracy: r.answered ? Math.round((r.correct / r.answered) * 1000) / 1000 : null,
            };
          })
          .filter((r) => r.participant)
          .sort(
            (a, b) =>
              (a.program_rank ?? 0) - (b.program_rank ?? 0) ||
              a.participant.full_name.localeCompare(b.participant.full_name),
          ),
        questions: quizSlides.map(({ session, slide }) => {
          const rs = d.responses.filter((r) => r.session_id === session.id && r.slide_id === slide.id);
          const correct = rs.filter((r) => r.is_correct).length;
          return {
            session_id: session.id,
            slide_id: slide.id,
            title: slide.title,
            answered: rs.length,
            correct,
            accuracy: rs.length ? Math.round((correct / rs.length) * 1000) / 1000 : null,
          };
        }),
      },
      open_ended: [...allIds].flatMap((sid) => {
        const session = d.sessions.find((x) => x.id === sid)!;
        return deckSlides(d, session.deck_id)
          .filter((s) => s.type === "open_ended")
          .map((slide) => ({
            session_id: sid,
            slide_id: slide.id,
            question: slide.title,
            answers: d.responses
              .filter((r) => r.session_id === sid && r.slide_id === slide.id && r.moderation_status !== "rejected")
              .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
              .map((r) => ({
                text: String(r.answer.text ?? ""),
                participant_name: d.participants.find((p) => p.id === r.participant_id)?.full_name ?? null,
                submitted_at: r.submitted_at,
              })),
          }));
      }),
    };
  },

  trainerReport: ({ d, params }): TrainerReport => buildTrainerReport(d, params.id!),
  trainerViewReport: ({ d, trainer }): TrainerReport => buildTrainerReport(d, trainer!.id),
  createTrainerViewLink: ({ d, params, admin, baseUrl }) => {
    const trainer = need(d.trainers.find((t) => t.id === params.id));
    const ts = nowIso();
    let revoked = 0;
    for (const t of d.trainer_view_tokens)
      if (t.trainer_id === trainer.id && !t.revoked_at) {
        t.revoked_at = ts;
        revoked += 1;
      }
    const token = newAccessToken();
    const expires = new Date(Date.now() + 90 * 864e5).toISOString();
    d.trainer_view_tokens.push({
      id: uuid(),
      trainer_id: trainer.id,
      token,
      expires_at: expires,
      revoked_at: null,
      created_at: ts,
    });
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "trainer.view_link",
      entity_type: "trainer",
      entity_id: trainer.id,
      details: { previous_links_revoked: revoked },
    });
    return { link_url: `${baseUrl}/t/${token}`, token_expires_at: expires };
  },

  companyReport: ({ d, params, query }): CompanyReport => {
    const company = need(d.companies.find((c) => c.id === params.id));
    const includeNames = query.include_names === "true";
    return {
      generated_at: nowIso(),
      company: { id: company.id, name: company.name, logo_url: company.logo_url },
      include_names: includeNames,
      programs: d.programs
        .filter((p) => p.company_id === company.id)
        .sort((a, b) => b.start_date.localeCompare(a.start_date))
        .map((program) => {
          const ids = new Set(d.sessions.filter((s) => s.program_id === program.id).map((s) => s.id));
          const enrolled = activeEnrolments(d, program.id);
          const joined = new Set(
            d.session_participations.filter((sp) => ids.has(sp.session_id)).map((sp) => sp.participant_id),
          );
          const quiz = programQuiz(d, program.id);
          const answered = [...quiz.people.values()].reduce((t, p) => t + p.answered, 0);
          const correct = [...quiz.people.values()].reduce((t, p) => t + p.correct, 0);
          const feedbackIds = feedbackSessionIds(d, program.id);
          const submitted = new Set([
            ...respondedInSessions(d, feedbackIds),
            ...d.session_participations
              .filter((sp) => feedbackIds.has(sp.session_id) && sp.completed_at)
              .map((sp) => sp.participant_id),
          ]);
          return {
            program_id: program.id,
            title: program.title,
            start_date: program.start_date,
            end_date: program.end_date,
            trainers: toProgram(d, program).trainers.map((t) => t.name),
            participant_count: enrolled.length,
            attendance: enrolled.filter((e) => joined.has(e.participant_id)).length,
            overall_score: average(trainerRatingValues(d, ids)),
            average_quiz_accuracy: answered ? Math.round((correct / answered) * 1000) / 1000 : null,
            participants: includeNames
              ? enrolled
                  .map((e) => {
                    const p = d.participants.find((x) => x.id === e.participant_id)!;
                    return {
                      full_name: p.full_name,
                      employee_code: p.employee_code,
                      department: p.department,
                      quiz_points: quiz.sessions.length ? (quiz.people.get(p.id)?.total ?? 0) : null,
                      feedback_submitted: submitted.has(p.id),
                    };
                  })
                  .sort((a, b) => a.full_name.localeCompare(b.full_name))
              : null,
          };
        }),
    };
  },
};
