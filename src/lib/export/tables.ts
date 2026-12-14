/**
 * Report tables. The report screens and the Excel/CSV exports are built from these same functions,
 * so what you see on screen is what you get in the file.
 */
import type {
  CompanyReport,
  ProgramReport,
  ReportParticipant,
  SessionReport,
  SlideResults,
  TrainerReport,
} from "@/lib/schemas";
import { isQuizType, isResponseType } from "@/lib/schemas";

export type Cell = string | number | boolean | null;
export interface Table {
  title: string;
  header: string[];
  rows: Cell[][];
}

/** "2026-12-13 16:05" in India time. Same in the table, the CSV and Excel. */
export function istStamp(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const yesNo = (b: boolean) => (b ? "Yes" : "No");
/** A 0..1 fraction as a percentage with one decimal. */
export const pct = (x: number | null | undefined) => (x === null || x === undefined ? "" : Math.round(x * 1000) / 10);

const sourceLabel = (p: ReportParticipant) => (p.source === "walk_in" ? "Walk-in" : "Registered");
const viaLabel = (v: string | null) => (v === "join_code" ? "Join code" : v === "whatsapp_link" ? "WhatsApp link" : "");

export function slideTitle(s: SessionReport["slides"][number], index: number) {
  return `${index + 1}. ${s.slide.title.trim() || s.slide.type.replace(/_/g, " ")}`;
}

/** The main report table: one row per person, one column per question. */
export function sessionTable(r: SessionReport): Table {
  const cols = r.slides.map((s, i) => ({ s, i })).filter(({ s }) => isResponseType(s.slide.type));
  const quiz = r.leaderboard !== null;
  const header = [
    "Name",
    "Mobile",
    "Company",
    "Department",
    "Designation",
    "Employee code",
    "Registration ID",
    "Registered or walk-in",
    "Joined via",
    "Join code used",
    "Joined at",
    "Completed at",
    ...cols.map(({ s, i }) => slideTitle(s, i)),
    ...(quiz ? ["Total points", "Rank"] : []),
    "Answered",
  ];
  const rows = r.rows.map((row) => {
    const p = row.participant;
    return [
      p.full_name,
      p.mobile,
      p.company_name ?? "",
      p.department ?? "",
      p.designation ?? "",
      p.employee_code ?? "",
      p.registration_id ?? "",
      sourceLabel(p),
      viaLabel(row.join_source),
      yesNo(row.join_code_used),
      istStamp(row.joined_at),
      istStamp(row.completed_at),
      ...cols.map(({ s }) => {
        const a = row.answers.find((x) => x.slide_id === s.slide.id);
        if (!a) return "";
        return isQuizType(s.slide.type)
          ? `${a.display} (${a.is_correct ? "correct" : "wrong"}, ${a.points_awarded ?? 0} pts)`
          : a.display;
      }),
      ...(quiz ? [row.total_points ?? 0, row.rank ?? ""] : []),
      row.answers.length ? "Yes" : "No",
    ] as Cell[];
  });
  return { title: "Responses", header, rows };
}

/** One row per answer (long format), handy for pivot tables. */
export function rawResponsesTable(r: SessionReport): Table {
  const order = new Map(r.slides.map((s, i) => [s.slide.id, { i, s }]));
  const rows: Cell[][] = [];
  for (const row of r.rows)
    for (const a of row.answers) {
      const meta = order.get(a.slide_id);
      rows.push([
        row.participant.full_name,
        row.participant.mobile,
        row.participant.company_name ?? "",
        row.participant.employee_code ?? "",
        meta ? meta.i + 1 : "",
        meta?.s.slide.title ?? "",
        meta?.s.slide.type ?? "",
        a.display,
        a.is_correct === null ? "" : yesNo(a.is_correct),
        a.points_awarded ?? "",
        a.response_time_ms === null ? "" : Math.round(a.response_time_ms) / 1000,
        istStamp(a.submitted_at),
        istStamp(a.updated_at),
      ]);
    }
  return {
    title: "Raw responses",
    header: [
      "Name",
      "Mobile",
      "Company",
      "Employee code",
      "Slide no.",
      "Question",
      "Type",
      "Answer",
      "Correct",
      "Points",
      "Time taken (s)",
      "Submitted at",
      "Changed at",
    ],
    rows,
  };
}

export function nonRespondersTable(r: SessionReport): Table {
  return {
    title: "Not responded",
    header: ["Name", "Mobile", "Company", "Department", "Employee code", "Registered or walk-in"],
    rows: r.non_responders.map((p) => [
      p.full_name,
      p.mobile,
      p.company_name ?? "",
      p.department ?? "",
      p.employee_code ?? "",
      sourceLabel(p),
    ]),
  };
}

export function totalsTable(r: SessionReport): Table {
  const t = r.totals;
  return {
    title: "Summary",
    header: ["Measure", "Value"],
    rows: [
      ["Session", r.session.title],
      ["Program", r.program.title],
      ...(r.program.company ? [["Company", r.program.company.name] as Cell[]] : []),
      ["Trainers", r.program.trainers.map((x) => x.name).join(", ")],
      ["Status", r.session.status],
      ["Report generated (IST)", istStamp(r.generated_at)],
      ["Enrolled", t.expected],
      ["Joined", t.joined],
      ["Answered at least one question", t.responded],
      ["Finished (self-paced)", t.completed],
      ["Response rate (%)", pct(t.response_rate)],
      ["Walk-ins", t.walkins],
      ["Got in with the join code", t.join_code_entries],
    ],
  };
}

/** A short summary of one slide's combined results, or null for slides with nothing to summarise. */
export function slideSummary(results: SlideResults | null): Table | null {
  if (!results) return null;
  const t = (header: string[], rows: Cell[][]): Table => ({ title: "Summary", header, rows });
  switch (results.type) {
    case "multiple_choice":
    case "quiz_select":
      return t(
        ["Option", "Answers", "Percent", ...(results.type === "quiz_select" ? ["Correct answer"] : [])],
        results.options.map((o) => [
          o.label,
          o.count,
          o.percent,
          ...(results.type === "quiz_select" ? [o.is_correct ? "Yes" : ""] : []),
        ]),
      );
    case "word_cloud":
      return t(
        ["Word", "Times said"],
        results.words.map((w) => [w.text, w.count]),
      );
    case "open_ended":
      return t(
        ["Answer", "Submitted at"],
        results.entries.map((e) => [e.text, istStamp(e.submitted_at)]),
      );
    case "scales": {
      const levels = Array.from({ length: results.max - results.min + 1 }, (_, i) => results.min + i);
      return t(
        ["Statement", "Average", "Answers", ...levels.map((v) => `Rated ${v}`)],
        results.statements.map((s) => [s.label, s.average, s.count, ...s.distribution]),
      );
    }
    case "ranking":
      return t(
        ["Item", "Average position", "Ranked first by"],
        results.options.map((o) => [o.label, o.average_position, o.first_place_count]),
      );
    case "hundred_points":
      return t(
        ["Option", "Total points", "Average points"],
        results.options.map((o) => [o.label, o.total_points, o.average_points]),
      );
    case "grid_2x2":
      return t(
        ["Item", "Average across", "Average up", "Answers"],
        results.items.map((i) => [i.label, i.average_x, i.average_y, i.count]),
      );
    case "guess_number":
      return t(
        ["Measure", "Value"],
        [
          ["Average guess", results.average],
          ["Middle guess (median)", results.median],
          ["Correct number", results.correct_value],
          ["Guesses", results.total_responses],
        ],
      );
    case "quick_form":
      return t(
        ["Field", "Answered by"],
        results.fields.map((f) => [f.label, f.answered_count]),
      );
    case "quiz_type_answer":
      return t(
        ["Answer", "Times typed", "Correct"],
        (results.top_answers ?? []).map((a) => [a.text, a.count, a.is_correct ? "Yes" : ""]),
      );
    case "qna":
      return t(
        ["Question", "Votes", "Status"],
        results.questions.map((q) => [q.text, q.upvote_count, q.status]),
      );
    case "leaderboard":
      return t(
        ["Rank", "Name", "Points", "Correct answers"],
        results.leaderboard.entries.map((e) => [e.rank, e.display_name, e.points, e.correct_count]),
      );
    default:
      return null;
  }
}

/** Responses of one slide, one row per person. Rating slides get one column per statement. */
export function slideResponsesTable(r: SessionReport, slideId: string): Table {
  const entry = r.slides.find((s) => s.slide.id === slideId)!;
  const statements = entry.slide.type === "scales" ? entry.slide.options.filter((o) => o.kind === "statement") : [];
  const quiz = isQuizType(entry.slide.type);
  const header = [
    "Name",
    "Mobile",
    "Company",
    "Answer",
    ...statements.map((s) => s.label),
    ...(quiz ? ["Correct", "Points", "Time taken (s)"] : []),
    "Submitted at",
  ];
  const rows: Cell[][] = [];
  for (const row of r.rows) {
    const a = row.answers.find((x) => x.slide_id === slideId);
    if (!a) continue;
    const ratings = ((a.answer as { ratings?: Record<string, number> }).ratings ?? {}) as Record<string, number>;
    rows.push([
      row.participant.full_name,
      row.participant.mobile,
      row.participant.company_name ?? "",
      a.display,
      ...statements.map((s) => ratings[s.id] ?? ""),
      ...(quiz
        ? [
            a.is_correct === null ? "" : yesNo(a.is_correct),
            a.points_awarded ?? "",
            a.response_time_ms === null ? "" : Math.round(a.response_time_ms) / 1000,
          ]
        : []),
      istStamp(a.submitted_at),
    ]);
  }
  return { title: "Answers", header, rows };
}

// ---------- program, trainer, company ----------

export function programTables(r: ProgramReport): Table[] {
  const sessionTitles = new Map(r.quiz.sessions.map((s) => [s.session_id, s.title]));
  return [
    {
      title: "Summary",
      header: ["Measure", "Value"],
      rows: [
        ["Program", r.program.title],
        ...(r.program.company ? [["Company", r.program.company.name] as Cell[]] : []),
        ["Trainers", r.program.trainers.map((t) => t.name).join(", ")],
        ["Report generated (IST)", istStamp(r.generated_at)],
        ["Overall trainer score (out of 5)", r.feedback.overall_score],
        ["Net promoter score", r.feedback.nps],
        ["Enrolled", r.feedback.expected],
        ["Gave feedback", r.feedback.responded],
        ["Response rate (%)", pct(r.feedback.response_rate)],
      ],
    },
    {
      title: "Feedback statements",
      header: ["Statement", "Average", "Answers", "Lowest option", "Highest option"],
      rows: r.feedback.statements.map((s) => [s.label, s.average, s.count, s.min, s.max]),
    },
    {
      title: "Quiz participants",
      header: [
        "Program rank",
        "Name",
        "Mobile",
        "Company",
        "Employee code",
        "Total points",
        "Accuracy (%)",
        ...r.quiz.sessions.map((s) => `${s.title} (points)`),
      ],
      rows: r.quiz.participants.map((p) => [
        p.program_rank ?? "",
        p.participant.full_name,
        p.participant.mobile,
        p.participant.company_name ?? "",
        p.participant.employee_code ?? "",
        p.total_points,
        pct(p.accuracy),
        ...r.quiz.sessions.map((s) => p.by_session[s.session_id]?.points ?? ""),
      ]),
    },
    {
      title: "Quiz questions",
      header: ["Quiz", "Question", "Answered", "Correct", "Accuracy (%)"],
      rows: r.quiz.questions.map((q) => [
        sessionTitles.get(q.session_id) ?? "",
        q.title,
        q.answered,
        q.correct,
        pct(q.accuracy),
      ]),
    },
    {
      title: "Written answers",
      header: ["Question", "Answer", "Name", "Submitted at"],
      rows: r.open_ended.flatMap((q) =>
        q.answers.map((a) => [q.question, a.text, a.participant_name ?? "", istStamp(a.submitted_at)] as Cell[]),
      ),
    },
  ];
}

export function trainerTables(r: TrainerReport): Table[] {
  return [
    {
      title: "Programs",
      header: ["Program", "Company", "Start", "End", "Role", "Overall score (out of 5)", "Response rate (%)"],
      rows: r.programs.map((p) => [
        p.title,
        p.company_name,
        p.start_date,
        p.end_date,
        p.role === "lead" ? "Lead" : "Co-trainer",
        p.overall_score,
        pct(p.response_rate),
      ]),
    },
    {
      title: "Statements",
      header: ["Program", "Statement", "Average", "Answers"],
      rows: r.programs.flatMap((p) => p.statements.map((s) => [p.title, s.label, s.average, s.count] as Cell[])),
    },
  ];
}

export function companyTables(r: CompanyReport): Table[] {
  const out: Table[] = [
    {
      title: "Programs",
      header: [
        "Program",
        "Start",
        "End",
        "Trainers",
        "Participants",
        "Attended",
        "Overall trainer score (out of 5)",
        "Quiz accuracy (%)",
      ],
      rows: r.programs.map((p) => [
        p.title,
        p.start_date,
        p.end_date,
        p.trainers.join(", "),
        p.participant_count,
        p.attendance,
        p.overall_score,
        pct(p.average_quiz_accuracy),
      ]),
    },
  ];
  if (r.include_names)
    out.push({
      title: "Participants",
      header: ["Program", "Name", "Employee code", "Department", "Quiz points", "Gave feedback"],
      rows: r.programs.flatMap((p) =>
        (p.participants ?? []).map(
          (x) =>
            [
              p.title,
              x.full_name,
              x.employee_code ?? "",
              x.department ?? "",
              x.quiz_points,
              yesNo(x.feedback_submitted),
            ] as Cell[],
        ),
      ),
    });
  return out;
}
