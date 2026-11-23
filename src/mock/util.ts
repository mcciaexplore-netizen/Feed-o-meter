import crypto from "node:crypto";
import type { SlideType } from "@/lib/schemas";
import { slideDefaults } from "@/lib/slides/defaults";
import type { AuditLogRow, DeckRow, MockDb, SlideOptionRow, SlideRow } from "./db";

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

/** Unguessable participant token: 32 random bytes, base64url (43 chars). Contains no personal data. */
export const newAccessToken = () => crypto.randomBytes(32).toString("base64url");
export const newAdminToken = () => crypto.randomBytes(32).toString("base64url");
/** Token expiry rule: program end date (23:59 IST) + 30 days. */
export function tokenExpiry(endDate: string) {
  return new Date(new Date(`${endDate}T23:59:59+05:30`).getTime() + 30 * 864e5).toISOString();
}

export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** 6-digit join code, unique among sessions that are not closed. */
export function newJoinCode(d: MockDb, rand: () => number = Math.random): string {
  const taken = new Set(d.sessions.filter((s) => s.status !== "closed").map((s) => s.join_code));
  for (let i = 0; i < 1000; i++) {
    const code = String(100000 + Math.floor(rand() * 900000));
    if (!taken.has(code)) return code;
  }
  throw new Error("Could not allocate a join code");
}

/** Small seeded PRNG (mulberry32) so seed data is realistic but repeatable. */
export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function audit(
  d: MockDb,
  row: Omit<AuditLogRow, "id" | "created_at" | "details"> & { details?: Record<string, unknown> },
) {
  d.audit_log.push({ id: uuid(), created_at: nowIso(), details: {}, ...row });
}

// ---------- deck building ----------

export interface SlideSpec {
  type: SlideType;
  title?: string;
  description?: string | null;
  settings?: Record<string, unknown>;
  time_limit_sec?: number | null;
  speaker_notes?: string | null;
  options?: { label: string; is_correct?: boolean; kind?: SlideOptionRow["kind"]; meta?: Record<string, unknown> }[];
}

export function addSlide(d: MockDb, deckId: string, spec: SlideSpec, position?: number): SlideRow {
  const def = slideDefaults(spec.type);
  const ts = nowIso();
  const deckSlides = d.slides.filter((s) => s.deck_id === deckId).sort((a, b) => a.position - b.position);
  const pos = position ?? deckSlides.length;
  for (const s of deckSlides) if (s.position >= pos) s.position += 1;
  const slide: SlideRow = {
    id: uuid(),
    deck_id: deckId,
    position: pos,
    type: spec.type,
    title: spec.title ?? def.title,
    description: spec.description !== undefined ? spec.description : def.description,
    image_url: null,
    layout: "default",
    settings: { ...def.settings, ...(spec.settings ?? {}) },
    speaker_notes: spec.speaker_notes ?? null,
    time_limit_sec: spec.time_limit_sec !== undefined ? spec.time_limit_sec : def.time_limit_sec,
    created_at: ts,
    updated_at: ts,
  };
  d.slides.push(slide);
  const options = spec.options
    ? spec.options.map((o) => ({ kind: def.options[0]?.kind ?? "option", ...o }))
    : def.options;
  options.forEach((o, i) => {
    d.slide_options.push({
      id: uuid(),
      slide_id: slide.id,
      position: i,
      label: o.label,
      image_url: null,
      is_correct: o.is_correct ?? false,
      kind: o.kind,
      meta: o.meta ?? def.options[i]?.meta ?? {},
    });
  });
  return slide;
}

export function deckSlides(d: MockDb, deckId: string): SlideRow[] {
  return d.slides.filter((s) => s.deck_id === deckId).sort((a, b) => a.position - b.position);
}

export function slideOptions(d: MockDb, slideId: string): SlideOptionRow[] {
  return d.slide_options.filter((o) => o.slide_id === slideId).sort((a, b) => a.position - b.position);
}

/** Copy a deck with all slides and options (used when a session is created from a template). */
export function copyDeck(d: MockDb, sourceId: string, overrides: Partial<DeckRow> = {}): DeckRow {
  const src = d.decks.find((x) => x.id === sourceId);
  if (!src) throw new Error("deck not found");
  const ts = nowIso();
  const deck: DeckRow = {
    ...structuredClone(src),
    id: uuid(),
    is_template: false,
    template_category: src.template_category,
    source_deck_id: src.id,
    created_at: ts,
    updated_at: ts,
    ...overrides,
  };
  d.decks.push(deck);
  for (const s of deckSlides(d, src.id)) {
    const ns: SlideRow = { ...structuredClone(s), id: uuid(), deck_id: deck.id, created_at: ts, updated_at: ts };
    d.slides.push(ns);
    for (const o of slideOptions(d, s.id)) d.slide_options.push({ ...structuredClone(o), id: uuid(), slide_id: ns.id });
  }
  return deck;
}
