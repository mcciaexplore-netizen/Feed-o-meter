/**
 * Combined results per slide (BACKEND-RULES.md §7 "Who can see names").
 *  - viewer "projector": what the projector and phones see. No names, except author_name when the slide shows names.
 *  - viewer "presenter": the presenter's laptop. Also pending/hidden items for moderation. Still no names unless allowed.
 *  - viewer "participant": like the projector, plus upvoted_by_me / is_mine for Q&A.
 */
import { getSettings, isQuizType, type SlideResults } from "@/lib/schemas";
import { competitionRanks } from "@/lib/rules/scoring";
import { containsProfanity, leaderboardName, normaliseText } from "@/lib/rules/text";
import type { MockDb, ResponseRow, SessionRow, SessionSlideStateRow, SlideRow } from "./db";
import { slideOptions } from "./util";

export type Viewer = { kind: "projector" } | { kind: "presenter" } | { kind: "participant"; participantId: string };

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const avg = (xs: number[]) => (xs.length ? round2(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export function slideState(d: MockDb, session: SessionRow, slide: SlideRow): SessionSlideStateRow {
  const existing = d.session_slide_state.find((x) => x.session_id === session.id && x.slide_id === slide.id);
  if (existing) return existing;
  const hidden =
    session.results_hidden ||
    (slide.settings as { hide_results_until_reveal?: boolean }).hide_results_until_reveal === true;
  return {
    session_id: session.id,
    slide_id: slide.id,
    results_visible: !hidden,
    voting_locked: false,
    quiz_started_at: null,
    quiz_ends_at: null,
  };
}

/** Get the stored state row, creating it from the defaults when a control action first changes it. */
export function ensureSlideState(d: MockDb, session: SessionRow, slide: SlideRow): SessionSlideStateRow {
  let row = d.session_slide_state.find((x) => x.session_id === session.id && x.slide_id === slide.id);
  if (!row) {
    row = slideState(d, session, slide);
    d.session_slide_state.push(row);
  }
  return row;
}

export function quizEnded(state: SessionSlideStateRow, now = Date.now()) {
  return !!state.quiz_ends_at && Date.parse(state.quiz_ends_at) <= now;
}

function nameOf(d: MockDb, participantId: string) {
  return d.participants.find((p) => p.id === participantId)?.full_name ?? null;
}

/** Most common spelling of a word; on a tie prefer one starting with a capital ("Practical" over "practical"). */
function displaySpelling(spellings: Map<string, number>) {
  const capital = (w: string) => (w[0] && w[0] !== w[0].toLowerCase() ? 1 : 0);
  return [...spellings.entries()].sort(
    (a, b) => b[1] - a[1] || capital(b[0]) - capital(a[0]) || a[0].localeCompare(b[0]),
  )[0]![0];
}

export function computeResults(d: MockDb, session: SessionRow, slide: SlideRow, viewer: Viewer): SlideResults | null {
  const responses: ResponseRow[] = d.responses.filter((r) => r.session_id === session.id && r.slide_id === slide.id);
  const opts = slideOptions(d, slide.id);
  const state = slideState(d, session, slide);
  const base = { slide_id: slide.id, total_responses: responses.length };

  switch (slide.type) {
    case "multiple_choice":
    case "quiz_select": {
      const ended = slide.type === "quiz_select" && quizEnded(state);
      const counts = new Map<string, number>();
      for (const r of responses)
        for (const id of (r.answer.option_ids as string[]) ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
      return {
        ...base,
        type: slide.type,
        options: opts.map((o) => {
          const count = counts.get(o.id) ?? 0;
          return {
            option_id: o.id,
            label: o.label,
            count,
            percent: responses.length ? round1((count / responses.length) * 100) : 0,
            is_correct: slide.type === "quiz_select" && (ended || viewer.kind === "presenter") ? o.is_correct : null,
          };
        }),
      };
    }
    case "word_cloud": {
      const s = getSettings("word_cloud", slide.settings);
      const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
      for (const r of responses) {
        for (const w of (r.answer.words as string[]) ?? []) {
          if (s.profanity_filter && containsProfanity(w)) continue;
          const key = normaliseText(w);
          const g = groups.get(key) ?? { count: 0, spellings: new Map() };
          g.count += 1;
          const shown = w.trim().replace(/\s+/g, " ");
          g.spellings.set(shown, (g.spellings.get(shown) ?? 0) + 1);
          groups.set(key, g);
        }
      }
      const words = [...groups.values()]
        .map((g) => ({ text: displaySpelling(g.spellings), count: g.count }))
        .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text))
        .slice(0, 100);
      return { ...base, type: "word_cloud", words };
    }
    case "open_ended": {
      const s = getSettings("open_ended", slide.settings);
      const shown = responses
        .filter((r) => !s.moderation || viewer.kind === "presenter" || r.moderation_status === "approved")
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
      return {
        ...base,
        type: "open_ended",
        entries: shown.map((r) => ({
          response_id: r.id,
          text: String(r.answer.text ?? ""),
          submitted_at: r.submitted_at,
          moderation_status: r.moderation_status,
          author_name: s.show_names_on_projector ? nameOf(d, r.participant_id) : null,
        })),
      };
    }
    case "scales": {
      const s = getSettings("scales", slide.settings);
      return {
        ...base,
        type: "scales",
        min: s.min,
        max: s.max,
        statements: opts.map((o) => {
          const values = responses
            .map((r) => (r.answer.ratings as Record<string, number>)?.[o.id])
            .filter((v): v is number => typeof v === "number");
          const distribution = Array.from(
            { length: s.max - s.min + 1 },
            (_, i) => values.filter((v) => v === s.min + i).length,
          );
          return { option_id: o.id, label: o.label, count: values.length, average: avg(values), distribution };
        }),
      };
    }
    case "ranking": {
      const rows = opts.map((o) => {
        const positions = responses
          .map((r) => ((r.answer.order as string[]) ?? []).indexOf(o.id))
          .filter((i) => i >= 0)
          .map((i) => i + 1);
        return {
          option_id: o.id,
          label: o.label,
          average_position: avg(positions),
          first_place_count: positions.filter((p) => p === 1).length,
        };
      });
      rows.sort((a, b) => (a.average_position ?? Infinity) - (b.average_position ?? Infinity));
      return { ...base, type: "ranking", options: rows };
    }
    case "hundred_points":
      return {
        ...base,
        type: "hundred_points",
        options: opts.map((o) => {
          const values = responses.map((r) => (r.answer.points as Record<string, number>)?.[o.id] ?? 0);
          const total = values.reduce((a, b) => a + b, 0);
          return {
            option_id: o.id,
            label: o.label,
            total_points: total,
            average_points: values.length ? round1(total / values.length) : 0,
          };
        }),
      };
    case "grid_2x2": {
      const s = getSettings("grid_2x2", slide.settings);
      return {
        ...base,
        type: "grid_2x2",
        min: s.min,
        max: s.max,
        items: opts.map((o) => {
          const pts = responses
            .map((r) => (r.answer.positions as Record<string, { x: number; y: number }>)?.[o.id])
            .filter((p): p is { x: number; y: number } => !!p);
          return {
            option_id: o.id,
            label: o.label,
            count: pts.length,
            average_x: avg(pts.map((p) => p.x)),
            average_y: avg(pts.map((p) => p.y)),
          };
        }),
      };
    }
    case "guess_number": {
      const s = getSettings("guess_number", slide.settings);
      const values = responses
        .map((r) => Number(r.answer.value))
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      const counts = new Map<number, number>();
      for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
      const mid = Math.floor(values.length / 2);
      const median = values.length ? (values.length % 2 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2) : null;
      return {
        ...base,
        type: "guess_number",
        min: s.min,
        max: s.max,
        values: [...counts.entries()].map(([value, count]) => ({ value, count })),
        average: avg(values),
        median,
        correct_value: viewer.kind === "presenter" || state.results_visible ? s.correct_value : null,
      };
    }
    case "quick_form":
      return {
        ...base,
        type: "quick_form",
        fields: opts.map((o) => ({
          option_id: o.id,
          label: o.label,
          answered_count: responses.filter((r) => {
            const v = (r.answer.fields as Record<string, unknown>)?.[o.id];
            return v !== undefined && v !== "" && v !== false;
          }).length,
        })),
      };
    case "quiz_type_answer": {
      const ended = quizEnded(state);
      const correct = responses.filter((r) => r.is_correct).length;
      const tops = new Map<string, { text: string; count: number; is_correct: boolean }>();
      for (const r of responses) {
        const key = normaliseText(String(r.answer.text ?? ""));
        const t = tops.get(key) ?? { text: String(r.answer.text ?? "").trim(), count: 0, is_correct: !!r.is_correct };
        t.count += 1;
        tops.set(key, t);
      }
      const show = ended || viewer.kind === "presenter";
      return {
        ...base,
        type: "quiz_type_answer",
        correct_count: show ? correct : 0,
        incorrect_count: show ? responses.length - correct : 0,
        accepted_answers: show ? opts.map((o) => o.label) : null,
        top_answers: show ? [...tops.values()].sort((a, b) => b.count - a.count).slice(0, 10) : null,
      };
    }
    case "qna": {
      const myUpvotes =
        viewer.kind === "participant"
          ? new Set(d.qna_upvotes.filter((u) => u.participant_id === viewer.participantId).map((u) => u.question_id))
          : null;
      const s = getSettings("qna", slide.settings);
      const questions = d.qna_questions
        .filter((q) => q.session_id === session.id && q.slide_id === slide.id)
        .filter(
          (q) =>
            viewer.kind === "presenter" ||
            q.status === "visible" ||
            q.status === "answered" ||
            (viewer.kind === "participant" && q.participant_id === viewer.participantId),
        )
        .sort((a, b) => b.upvote_count - a.upvote_count || b.created_at.localeCompare(a.created_at))
        .map((q) => ({
          id: q.id,
          text: q.text,
          status: q.status,
          upvote_count: q.upvote_count,
          created_at: q.created_at,
          author_name: s.show_names_on_projector ? nameOf(d, q.participant_id) : null,
          upvoted_by_me: myUpvotes ? myUpvotes.has(q.id) : null,
          is_mine: viewer.kind === "participant" ? q.participant_id === viewer.participantId : null,
        }));
      return { ...base, total_responses: questions.length, type: "qna", questions };
    }
    case "leaderboard":
      return {
        ...base,
        total_responses: 0,
        type: "leaderboard",
        leaderboard: computeLeaderboard(d, session, getSettings("leaderboard", slide.settings).top_n, false),
      };
    default:
      return null;
  }
}

/** Session leaderboard: points across quiz slides, competition ranking, display names only. */
export function computeLeaderboard(d: MockDb, session: SessionRow, limit: number, withIds: boolean) {
  const quizSlideIds = new Set(
    d.slides.filter((s) => s.deck_id === session.deck_id && isQuizType(s.type)).map((s) => s.id),
  );
  const counted = d.session_slide_state.filter(
    (x) => x.session_id === session.id && quizSlideIds.has(x.slide_id) && x.quiz_started_at,
  ).length;
  const totals = new Map<string, { points: number; correct: number }>();
  for (const sp of d.session_participations.filter((x) => x.session_id === session.id))
    totals.set(sp.participant_id, { points: 0, correct: 0 });
  for (const r of d.responses) {
    if (r.session_id !== session.id || !quizSlideIds.has(r.slide_id)) continue;
    const t = totals.get(r.participant_id) ?? { points: 0, correct: 0 };
    t.points += r.points_awarded ?? 0;
    if (r.is_correct) t.correct += 1;
    totals.set(r.participant_id, t);
  }
  const ranked = competitionRanks(
    [...totals.entries()].map(([id, t]) => ({ id, points: t.points, correct: t.correct })),
  );
  ranked.sort((a, b) => a.rank - b.rank || (nameOf(d, a.id) ?? "").localeCompare(nameOf(d, b.id) ?? ""));
  return {
    session_id: session.id,
    total_players: ranked.length,
    quiz_slides_counted: counted,
    entries: ranked.slice(0, limit).map((r) => ({
      rank: r.rank,
      participant_id: withIds ? r.id : null,
      display_name: leaderboardName(nameOf(d, r.id) ?? "Participant"),
      points: r.points,
      correct_count: r.correct,
    })),
  };
}
