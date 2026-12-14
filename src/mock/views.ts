/** Row → API shape mappers. Output must satisfy the Zod response schemas (checked in dev by the router). */
import { getSettings } from "@/lib/schemas";
import type {
  Company,
  Deck,
  DeckWithSlides,
  LinkStatus,
  Program,
  ProgramParticipant,
  Session,
  Slide,
  Trainer,
} from "@/lib/schemas";
import type {
  CompanyRow,
  DeckRow,
  MockDb,
  ProgramParticipantRow,
  ProgramRow,
  SessionRow,
  SlideRow,
  TrainerRow,
} from "./db";
import { deckSlides, slideOptions } from "./util";

export function toCompany(d: MockDb, c: CompanyRow): Company {
  return { ...c, program_count: d.programs.filter((p) => p.company_id === c.id).length };
}

/** All 'trainer_rating' scale values given in a set of sessions. */
export function trainerRatingValues(d: MockDb, sessionIds: Set<string>): number[] {
  const values: number[] = [];
  const slideOk = new Map<string, boolean>();
  for (const r of d.responses) {
    if (!sessionIds.has(r.session_id)) continue;
    let ok = slideOk.get(r.slide_id);
    if (ok === undefined) {
      const s = d.slides.find((x) => x.id === r.slide_id);
      ok = !!s && s.type === "scales" && getSettings("scales", s.settings).report_role === "trainer_rating";
      slideOk.set(r.slide_id, ok);
    }
    if (!ok) continue;
    for (const it of d.response_items)
      if (it.response_id === r.id && it.value_number !== null) values.push(it.value_number);
  }
  return values;
}

export const average = (xs: number[]) =>
  xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null;

export function toTrainer(d: MockDb, t: TrainerRow): Trainer {
  const programIds = new Set(d.program_trainers.filter((pt) => pt.trainer_id === t.id).map((pt) => pt.program_id));
  const sessionIds = new Set(d.sessions.filter((s) => programIds.has(s.program_id)).map((s) => s.id));
  return { ...t, program_count: programIds.size, average_rating: average(trainerRatingValues(d, sessionIds)) };
}

export function toProgram(d: MockDb, p: ProgramRow): Program {
  const company = p.company_id ? d.companies.find((c) => c.id === p.company_id) : undefined;
  return {
    ...p,
    company: company ? { id: company.id, name: company.name, logo_url: company.logo_url } : null,
    trainers: d.program_trainers
      .filter((pt) => pt.program_id === p.id)
      .map((pt) => ({
        trainer_id: pt.trainer_id,
        role: pt.role,
        name: d.trainers.find((t) => t.id === pt.trainer_id)?.name ?? "Unknown",
      }))
      .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "lead" ? -1 : 1)),
    participant_count: d.program_participants.filter((pp) => pp.program_id === p.id && !pp.token_revoked_at).length,
    session_count: d.sessions.filter((s) => s.program_id === p.id).length,
    feedback_form: feedbackFormOf(d, p.id),
  };
}

function feedbackFormOf(d: MockDb, programId: string): Program["feedback_form"] {
  const f = d.event_feedback_forms.find((x) => x.program_id === programId);
  return f ? { title: f.title, question_count: f.question_count, source_deck_id: f.source_deck_id } : null;
}

export function linkStatus(pp: ProgramParticipantRow): LinkStatus {
  if (pp.token_revoked_at) return "revoked";
  if (pp.token_expires_at && new Date(pp.token_expires_at).getTime() < Date.now()) return "expired";
  if (pp.first_opened_at) return "opened";
  if (pp.link_sent_at) return "sent";
  return "not_sent";
}

export const linkUrl = (baseUrl: string, token: string) => `${baseUrl}/p/${token}`;

export function toProgramParticipant(d: MockDb, pp: ProgramParticipantRow, baseUrl: string): ProgramParticipant {
  const participant = d.participants.find((x) => x.id === pp.participant_id)!;
  return {
    id: pp.id,
    program_id: pp.program_id,
    participant,
    external_registration_id: pp.external_registration_id,
    enrolment_source: pp.enrolment_source,
    link_url: linkUrl(baseUrl, pp.access_token),
    link_status: linkStatus(pp),
    token_expires_at: pp.token_expires_at,
    token_revoked_at: pp.token_revoked_at,
    link_sent_at: pp.link_sent_at,
    first_opened_at: pp.first_opened_at,
    wrong_person_reported_at: pp.wrong_person_reported_at,
    join_code_used_at: pp.join_code_used_at,
    needs_review: pp.needs_review,
    review_reason: pp.review_reason,
    linked_into_participant_id: pp.linked_into_id
      ? (d.program_participants.find((x) => x.id === pp.linked_into_id)?.participant_id ?? null)
      : null,
    linked_at: pp.linked_at,
    created_at: pp.created_at,
  };
}

export function toSession(d: MockDb, s: SessionRow): Session {
  const parts = d.session_participations.filter((sp) => sp.session_id === s.id);
  const { version: _v, ...rest } = s;
  void _v;
  return {
    ...rest,
    slide_count: d.slides.filter((x) => x.deck_id === s.deck_id).length,
    participant_count: parts.length,
    completed_count: parts.filter((p) => p.completed_at).length,
  };
}

export function toSlide(d: MockDb, s: SlideRow): Slide {
  return { ...s, options: slideOptions(d, s.id) };
}

export function toDeck(d: MockDb, deck: DeckRow): Deck {
  return {
    ...deck,
    slide_count: d.slides.filter((s) => s.deck_id === deck.id).length,
    session_count: d.sessions.filter((s) => s.deck_id === deck.id || s.source_template_id === deck.id).length,
  };
}

export function toDeckWithSlides(d: MockDb, deck: DeckRow): DeckWithSlides {
  return { ...toDeck(d, deck), slides: deckSlides(d, deck.id).map((s) => toSlide(d, s)) };
}

export function isSessionOpen(s: SessionRow, now = Date.now()): boolean {
  if (s.status !== "live") return false;
  if (s.opens_at && new Date(s.opens_at).getTime() > now) return false;
  if (s.closes_at && new Date(s.closes_at).getTime() < now) return false;
  return true;
}
