import { z } from "zod";
import { DateOnly, DateTime, Id, JoinSource, named } from "./common";
import { Participant, Program, Session } from "./entities";
import { Leaderboard, SlideResults } from "./results";
import { AnswerSchema, Slide } from "./slides";

export const ReportParticipant = named(
  "ReportParticipant",
  Participant.pick({
    id: true,
    full_name: true,
    mobile: true,
    email: true,
    employee_code: true,
    department: true,
    designation: true,
    source: true,
  }).extend({
    company_name: z.string().nullable(),
    registration_id: z.string().nullable(),
  }),
);
export type ReportParticipant = z.infer<typeof ReportParticipant>;

export const ReportAnswer = named(
  "ReportAnswer",
  z.object({
    slide_id: Id,
    answer: AnswerSchema,
    display: z.string().meta({ description: "Human readable answer as it appears in the table and the Excel export" }),
    is_correct: z.boolean().nullable(),
    points_awarded: z.number().int().nullable(),
    response_time_ms: z.number().int().nullable(),
    submitted_at: DateTime,
    updated_at: DateTime,
  }),
);

export const SessionReport = named(
  "SessionReport",
  z.object({
    generated_at: DateTime,
    session: Session,
    program: Program,
    slides: z.array(z.object({ slide: Slide, results: SlideResults.nullable() })),
    rows: z.array(
      z.object({
        participant: ReportParticipant,
        join_source: JoinSource.nullable(),
        join_code_used: z
          .boolean()
          .meta({ description: "Flag: got in through the join code at least once (check for misuse)" }),
        joined_at: DateTime.nullable(),
        completed_at: DateTime.nullable(),
        answers: z.array(ReportAnswer),
        total_points: z.number().int().nullable(),
        rank: z.number().int().nullable(),
      }),
    ),
    non_responders: z
      .array(ReportParticipant)
      .meta({ description: "Enrolled, but no response on any interactive slide" }),
    totals: z.object({
      expected: z.number().int(),
      joined: z.number().int(),
      responded: z.number().int(),
      completed: z.number().int(),
      response_rate: z.number().nullable(),
      walkins: z.number().int(),
      join_code_entries: z.number().int(),
    }),
    leaderboard: Leaderboard.nullable(),
  }),
);
export type SessionReport = z.infer<typeof SessionReport>;

export const StatementSummary = named(
  "StatementSummary",
  z.object({
    label: z.string(),
    average: z.number().nullable(),
    count: z.number().int(),
    min: z.number().int(),
    max: z.number().int(),
  }),
);

export const ProgramReport = named(
  "ProgramReport",
  z.object({
    generated_at: DateTime,
    program: Program,
    feedback: z.object({
      statements: z
        .array(StatementSummary)
        .meta({ description: "Every scales statement across the program's feedback sessions, grouped by label" }),
      overall_score: z.number().nullable().meta({ description: "Average of all session 1 to 5 ratings" }),
      nps: z
        .number()
        .nullable()
        .meta({ description: "0 to 10 'recommend' question: % promoters (9-10) minus % detractors (0-6)" }),
      response_rate: z.number().nullable(),
      responded: z.number().int(),
      expected: z.number().int(),
    }),
    quiz: z.object({
      sessions: z.array(z.object({ session_id: Id, title: z.string(), question_count: z.number().int() })),
      participants: z.array(
        z.object({
          participant: ReportParticipant,
          by_session: z.record(
            Id,
            z.object({ points: z.number().int(), rank: z.number().int().nullable(), correct: z.number().int() }),
          ),
          total_points: z.number().int().meta({ description: "Sum across all quiz sessions in the program" }),
          program_rank: z.number().int().nullable(),
          accuracy: z.number().nullable().meta({ description: "Correct answers / quiz questions answered" }),
        }),
      ),
      questions: z.array(
        z.object({
          session_id: Id,
          slide_id: Id,
          title: z.string(),
          answered: z.number().int(),
          correct: z.number().int(),
          accuracy: z.number().nullable(),
        }),
      ),
    }),
    open_ended: z.array(
      z.object({
        session_id: Id,
        slide_id: Id,
        question: z.string(),
        answers: z.array(
          z.object({ text: z.string(), participant_name: z.string().nullable(), submitted_at: DateTime }),
        ),
      }),
    ),
  }),
);
export type ProgramReport = z.infer<typeof ProgramReport>;

export const TrainerReport = named(
  "TrainerReport",
  z.object({
    generated_at: DateTime,
    trainer: z.object({ id: Id, name: z.string(), organisation: z.string().nullable() }),
    overall_average: z.number().nullable(),
    programs: z.array(
      z.object({
        program_id: Id,
        title: z.string(),
        company_name: z.string(),
        start_date: DateOnly,
        end_date: DateOnly,
        role: z.enum(["lead", "co_trainer"]),
        overall_score: z.number().nullable(),
        response_rate: z.number().nullable(),
        statements: z.array(StatementSummary),
      }),
    ),
  }),
  "Combined scores only. Never contains participant names.",
);
export type TrainerReport = z.infer<typeof TrainerReport>;

export const TrainerViewLink = named(
  "TrainerViewLink",
  z.object({
    link_url: z
      .string()
      .meta({ description: "Read-only link to send to the trainer. Opens their own report, nothing else." }),
    token_expires_at: DateTime,
  }),
  "Creating a new link revokes the previous one.",
);

export const CompanyReport = named(
  "CompanyReport",
  z.object({
    generated_at: DateTime,
    company: z.object({ id: Id, name: z.string(), logo_url: z.string().nullable() }),
    include_names: z.boolean(),
    programs: z.array(
      z.object({
        program_id: Id,
        title: z.string(),
        start_date: DateOnly,
        end_date: DateOnly,
        trainers: z.array(z.string()),
        participant_count: z.number().int(),
        attendance: z.number().int().meta({ description: "Participants who joined at least one session" }),
        overall_score: z.number().nullable(),
        average_quiz_accuracy: z.number().nullable(),
        participants: z
          .array(
            z.object({
              full_name: z.string(),
              employee_code: z.string().nullable(),
              department: z.string().nullable(),
              quiz_points: z.number().int().nullable(),
              feedback_submitted: z.boolean(),
            }),
          )
          .nullable()
          .meta({ description: "Only when include_names=true" }),
      }),
    ),
  }),
);
export type CompanyReport = z.infer<typeof CompanyReport>;
