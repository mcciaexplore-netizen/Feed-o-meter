/** Decks, slides, media and session setup (phase 2). Rules: BACKEND-RULES.md §8. */
import fs from "node:fs";
import path from "node:path";
import type { EndpointId } from "@/lib/contract/endpoints";
import { FormFieldMeta, SETTINGS_SCHEMAS, isQuizType, type SlideType, type SlideUpdateRequest } from "@/lib/schemas";
import { OPTION_RULES, quizOptionMeta, slideDefaults } from "@/lib/slides/defaults";
import type { DeckRow, MockDb, SlideOptionRow, SlideRow } from "../db";
import { MockError } from "../http";
import { dataPath } from "../mode";
import { addSlide, audit, copyDeck, deckSlides, newJoinCode, nowIso, slideOptions, uuid } from "../util";
import { toDeck, toDeckWithSlides, toSession, toSlide } from "../views";
import type { Handler } from "./admin";

export const mediaDir = () => dataPath("media");
const MEDIA_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
};
const MAX_UPLOAD = 5 * 1024 * 1024;

function need<T>(x: T | undefined): T {
  if (x === undefined) throw new MockError("NOT_FOUND");
  return x;
}
const fieldError = (pathName: string, message: string) =>
  new MockError("VALIDATION_ERROR", message, { fields: [{ path: pathName, message }] });

function renumber(d: MockDb, deckId: string) {
  deckSlides(d, deckId).forEach((s, i) => (s.position = i));
}
function touch(d: MockDb, deckId: string) {
  const deck = d.decks.find((x) => x.id === deckId);
  if (deck) deck.updated_at = nowIso();
  for (const s of d.sessions) if (s.deck_id === deckId) s.version += 1;
}
const slideHasAnswers = (d: MockDb, slideId: string) =>
  d.responses.some((r) => r.slide_id === slideId) || d.qna_questions.some((q) => q.slide_id === slideId);

/** Change a slide's type, keeping what still makes sense (title, image, notes, compatible options and settings). */
function convertType(d: MockDb, slide: SlideRow, type: SlideType) {
  const from = slide.type;
  const defs = slideDefaults(type);
  const schema = SETTINGS_SCHEMAS[type];
  const kept = Object.fromEntries(Object.entries(slide.settings).filter(([k]) => k in schema.shape));
  const parsed = schema.safeParse({ ...defs.settings, ...kept });
  slide.settings = parsed.success ? (parsed.data as Record<string, unknown>) : defs.settings;
  slide.type = type;
  if (!slide.title.trim()) slide.title = defs.title;
  slide.time_limit_sec = isQuizType(type) ? (slide.time_limit_sec ?? defs.time_limit_sec) : null;

  const oldOpts = slideOptions(d, slide.id);
  const newRule = OPTION_RULES[type];
  const oldRule = OPTION_RULES[from];
  d.slide_options = d.slide_options.filter((o) => o.slide_id !== slide.id);
  if (!newRule) return;
  const reuse = oldRule && oldOpts.length >= newRule.min ? oldOpts.slice(0, newRule.max) : null;
  const source = reuse
    ? reuse.map((o) => ({ label: o.label, image_url: o.image_url, is_correct: o.is_correct, meta: o.meta }))
    : defs.options.map((o) => ({ label: o.label, image_url: null, is_correct: !!o.is_correct, meta: o.meta ?? {} }));
  const anyCorrect = source.some((o) => o.is_correct);
  source.forEach((o, i) => {
    d.slide_options.push({
      id: uuid(),
      slide_id: slide.id,
      position: i,
      label: o.label,
      image_url: o.image_url,
      is_correct: type === "quiz_select" ? (anyCorrect ? o.is_correct : i === 0) : false,
      kind: newRule.kind,
      meta:
        type === "quiz_select"
          ? quizOptionMeta(i)
          : newRule.kind === "form_field"
            ? FormFieldMeta.parse(o.meta ?? {})
            : {},
    });
  });
}

function applyOptions(d: MockDb, slide: SlideRow, inputs: NonNullable<SlideUpdateRequest["options"]>) {
  const rule = OPTION_RULES[slide.type];
  if (!rule) {
    if (inputs.length) throw fieldError("options", "This slide type has no options.");
    return;
  }
  if (inputs.length < rule.min || inputs.length > rule.max)
    throw fieldError(
      "options",
      `Use ${rule.min === rule.max ? rule.min : `${rule.min} to ${rule.max}`} ${rule.noun}s.`,
    );
  if (slide.type === "quiz_select" && !inputs.some((o) => o.is_correct))
    throw fieldError("options", "Mark at least one correct answer.");
  inputs.forEach((o, i) => {
    if (!o.label.trim() && rule.kind !== "form_field")
      throw fieldError(`options.${i}.label`, `Fill in ${rule.noun} ${i + 1}.`);
  });

  const existing = slideOptions(d, slide.id);
  const keepIds = new Set(inputs.map((o) => o.id).filter(Boolean) as string[]);
  const removed = existing.filter((o) => !keepIds.has(o.id));
  if (removed.length) {
    const used = new Set(d.response_items.map((it) => it.slide_option_id));
    if (removed.some((o) => used.has(o.id)))
      throw new MockError(
        "CONFLICT",
        "Some of these options already have answers. Reset the results before removing them.",
      );
  }
  const next: SlideOptionRow[] = inputs.map((o, i) => {
    const prev = o.id ? existing.find((e) => e.id === o.id) : undefined;
    if (o.id && !prev) throw fieldError(`options.${i}.id`, "Unknown option.");
    let meta: Record<string, unknown> = { ...(prev?.meta ?? {}), ...(o.meta ?? {}) };
    if (slide.type === "quiz_select") meta = quizOptionMeta(i);
    if (rule.kind === "form_field") {
      const m = FormFieldMeta.safeParse(meta);
      if (!m.success) throw fieldError(`options.${i}.meta`, "Field settings are not valid.");
      if (m.data.field_type === "dropdown" && m.data.choices.filter((c) => c.trim()).length < 2)
        throw fieldError(`options.${i}.meta.choices`, "A dropdown needs at least 2 choices.");
      meta = m.data;
    }
    return {
      id: prev?.id ?? uuid(),
      slide_id: slide.id,
      position: i,
      label: o.label.trim(),
      image_url: o.image_url !== undefined ? o.image_url : (prev?.image_url ?? null),
      is_correct: slide.type === "quiz_select" ? !!o.is_correct : false,
      kind: rule.kind,
      meta,
    };
  });
  d.slide_options = d.slide_options.filter((o) => o.slide_id !== slide.id).concat(next);
}

export const deckHandlers: Partial<Record<EndpointId, Handler>> = {
  createDeck: ({ d, body, admin }) => {
    const input = body as {
      title: string;
      description?: string | null;
      is_template: boolean;
      template_category?: DeckRow["template_category"];
      default_pace_mode?: DeckRow["default_pace_mode"];
      theme?: DeckRow["theme"];
    };
    const ts = nowIso();
    const deck: DeckRow = {
      id: uuid(),
      title: input.title,
      description: input.description ?? null,
      is_template: input.is_template,
      template_category: input.template_category ?? null,
      default_pace_mode: input.default_pace_mode ?? null,
      source_deck_id: null,
      theme: input.theme ?? { name: "light", show_client_logo: true },
      created_by: admin!.id,
      created_at: ts,
      updated_at: ts,
    };
    d.decks.push(deck);
    return toDeckWithSlides(d, deck);
  },
  updateDeck: ({ d, params, body }) => {
    const deck = need(d.decks.find((x) => x.id === params.id));
    const input = body as Partial<DeckRow>;
    for (const k of ["title", "description", "is_template", "template_category", "default_pace_mode"] as const)
      if (input[k] !== undefined) (deck as unknown as Record<string, unknown>)[k] = input[k];
    if (input.theme) deck.theme = { ...deck.theme, ...input.theme };
    touch(d, deck.id);
    return toDeck(d, deck);
  },
  deleteDeck: ({ d, params, admin }) => {
    const deck = need(d.decks.find((x) => x.id === params.id));
    if (d.sessions.some((s) => s.deck_id === deck.id)) throw new MockError("DECK_HAS_SESSIONS");
    const slideIds = new Set(d.slides.filter((s) => s.deck_id === deck.id).map((s) => s.id));
    d.slide_options = d.slide_options.filter((o) => !slideIds.has(o.slide_id));
    d.slides = d.slides.filter((s) => s.deck_id !== deck.id);
    for (const x of d.decks) if (x.source_deck_id === deck.id) x.source_deck_id = null;
    for (const s of d.sessions) if (s.source_template_id === deck.id) s.source_template_id = null;
    d.decks = d.decks.filter((x) => x.id !== deck.id);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "deck.delete",
      entity_type: "deck",
      entity_id: deck.id,
      details: { title: deck.title },
    });
    return { ok: true };
  },
  duplicateDeck: ({ d, params, body, admin }) => {
    const src = need(d.decks.find((x) => x.id === params.id));
    const input = (body ?? {}) as { title?: string; is_template?: boolean };
    const copy = copyDeck(d, src.id, {
      title: input.title?.trim() || `${src.title} (copy)`,
      is_template: input.is_template ?? src.is_template,
      created_by: admin!.id,
    });
    return toDeckWithSlides(d, copy);
  },

  createSlide: ({ d, params, body }) => {
    const deck = need(d.decks.find((x) => x.id === params.id));
    const input = body as { type: SlideType; position?: number; title?: string };
    const count = d.slides.filter((s) => s.deck_id === deck.id).length;
    const pos = Math.min(input.position ?? count, count);
    const slide = addSlide(d, deck.id, { type: input.type, ...(input.title ? { title: input.title } : {}) }, pos);
    touch(d, deck.id);
    return toSlide(d, slide);
  },
  updateSlide: ({ d, params, body }) => {
    const slide = need(d.slides.find((s) => s.id === params.id));
    const input = body as SlideUpdateRequest;
    if (input.type && input.type !== slide.type) {
      if (slideHasAnswers(d, slide.id))
        throw new MockError(
          "CONFLICT",
          "This question already has answers, so its type cannot change. Duplicate it instead.",
        );
      convertType(d, slide, input.type);
    }
    if (input.title !== undefined) slide.title = input.title;
    if (input.description !== undefined) slide.description = input.description;
    if (input.image_url !== undefined) slide.image_url = input.image_url;
    if (input.layout !== undefined) slide.layout = input.layout;
    if (input.speaker_notes !== undefined) slide.speaker_notes = input.speaker_notes;
    if (input.time_limit_sec !== undefined)
      slide.time_limit_sec = isQuizType(slide.type) ? (input.time_limit_sec ?? 20) : null;
    if (input.settings) {
      const parsed = SETTINGS_SCHEMAS[slide.type].safeParse({ ...slide.settings, ...input.settings });
      if (!parsed.success)
        throw new MockError("VALIDATION_ERROR", undefined, {
          fields: parsed.error.issues.map((i) => ({ path: `settings.${i.path.join(".")}`, message: i.message })),
        });
      const s = parsed.data as Record<string, unknown>;
      if (slide.type === "scales" && Number(s.max) <= Number(s.min))
        throw fieldError("settings.max", "The highest value must be above the lowest.");
      if ((slide.type === "guess_number" || slide.type === "grid_2x2") && Number(s.max) <= Number(s.min))
        throw fieldError("settings.max", "The maximum must be above the minimum.");
      slide.settings = s;
    }
    if (input.options) applyOptions(d, slide, input.options);
    slide.updated_at = nowIso();
    touch(d, slide.deck_id);
    return toSlide(d, slide);
  },
  deleteSlide: ({ d, params, admin }) => {
    const slide = need(d.slides.find((s) => s.id === params.id));
    if (slideHasAnswers(d, slide.id))
      throw new MockError("CONFLICT", "This slide already has answers and cannot be deleted. Reset its results first.");
    d.slide_options = d.slide_options.filter((o) => o.slide_id !== slide.id);
    d.slides = d.slides.filter((s) => s.id !== slide.id);
    d.session_slide_state = d.session_slide_state.filter((x) => x.slide_id !== slide.id);
    for (const s of d.sessions) if (s.current_slide_id === slide.id) s.current_slide_id = null;
    renumber(d, slide.deck_id);
    touch(d, slide.deck_id);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "slide.delete",
      entity_type: "slide",
      entity_id: slide.id,
      details: { title: slide.title, type: slide.type },
    });
    return { ok: true };
  },
  duplicateSlide: ({ d, params }) => {
    const src = need(d.slides.find((s) => s.id === params.id));
    for (const s of d.slides) if (s.deck_id === src.deck_id && s.position > src.position) s.position += 1;
    const ts = nowIso();
    const copy: SlideRow = {
      ...structuredClone(src),
      id: uuid(),
      position: src.position + 1,
      created_at: ts,
      updated_at: ts,
    };
    d.slides.push(copy);
    for (const o of slideOptions(d, src.id))
      d.slide_options.push({ ...structuredClone(o), id: uuid(), slide_id: copy.id });
    touch(d, src.deck_id);
    return toSlide(d, copy);
  },
  reorderSlides: ({ d, params, body }) => {
    const deck = need(d.decks.find((x) => x.id === params.id));
    const ids = (body as { slide_ids: string[] }).slide_ids;
    const current = deckSlides(d, deck.id);
    if (ids.length !== current.length || new Set(ids).size !== ids.length || !current.every((s) => ids.includes(s.id)))
      throw fieldError("slide_ids", "Send every slide of the deck exactly once.");
    ids.forEach((id, i) => (d.slides.find((s) => s.id === id)!.position = i));
    touch(d, deck.id);
    return toDeckWithSlides(d, deck);
  },

  uploadMedia: async ({ d, req, admin }) => {
    // the web version keeps its data in a database, not on a disk, so there is nowhere to put an image yet
    if (process.env.VERCEL)
      throw new MockError("NOT_IMPLEMENTED", "Uploading images is not available on the web version yet.");
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw fieldError("file", "Send the image as multipart/form-data in a field named file.");
    }
    const file = form.get("file");
    if (!(file instanceof File)) throw fieldError("file", "Choose an image to upload.");
    const ext = MEDIA_TYPES[file.type];
    if (!ext) throw new MockError("UNSUPPORTED_MEDIA_TYPE");
    if (file.size > MAX_UPLOAD) throw new MockError("UPLOAD_TOO_LARGE");
    if (file.size === 0) throw fieldError("file", "The file is empty.");
    const id = uuid();
    fs.mkdirSync(mediaDir(), { recursive: true });
    fs.writeFileSync(path.join(mediaDir(), `${id}${ext}`), Buffer.from(await file.arrayBuffer()));
    const row = {
      id,
      url: `${new URL(req.url).pathname.startsWith("/api/v1/") ? "/api/v1" : "/api/mock"}/_media/${id}${ext}`,
      file_name: file.name || `image${ext}`,
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: admin!.id,
      created_at: nowIso(),
    };
    d.media_assets.push(row);
    const { uploaded_by: _u, ...pub } = row;
    void _u;
    return pub;
  },

  createSession: ({ d, params, body, admin }) => {
    const program = need(d.programs.find((p) => p.id === params.id));
    const input = body as {
      title: string;
      template_deck_id: string;
      pace_mode: "presenter" | "audience";
      allow_walkins: boolean;
      results_hidden: boolean;
      opens_at?: string | null;
      closes_at?: string | null;
    };
    const tpl = need(d.decks.find((x) => x.id === input.template_deck_id));
    if (input.opens_at && input.closes_at && input.closes_at <= input.opens_at)
      throw fieldError("closes_at", "The closing time must be after the opening time.");
    const deck = copyDeck(d, tpl.id, { title: input.title, is_template: false, created_by: admin!.id });
    if (input.pace_mode === "presenter" && !deckSlides(d, deck.id).some((s) => s.type === "join_instructions"))
      addSlide(d, deck.id, { type: "join_instructions" }, 0);
    const ts = nowIso();
    const session = {
      id: uuid(),
      program_id: program.id,
      deck_id: deck.id,
      source_template_id: tpl.id,
      title: input.title,
      join_code: newJoinCode(d),
      pace_mode: input.pace_mode,
      status: "draft" as const,
      current_slide_id: null,
      results_hidden: input.results_hidden,
      allow_walkins: input.allow_walkins,
      show_join_strip: true,
      opens_at: input.opens_at ?? null,
      closes_at: input.closes_at ?? null,
      started_at: null,
      ended_at: null,
      created_by: admin!.id,
      created_at: ts,
      version: 1,
    };
    d.sessions.push(session);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "session.create",
      entity_type: "session",
      entity_id: session.id,
      details: { template: tpl.title },
    });
    return toSession(d, session);
  },
  updateSession: ({ d, params, body }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    const input = body as Partial<typeof s>;
    const opens = input.opens_at !== undefined ? input.opens_at : s.opens_at;
    const closes = input.closes_at !== undefined ? input.closes_at : s.closes_at;
    if (opens && closes && closes <= opens)
      throw fieldError("closes_at", "The closing time must be after the opening time.");
    if (input.pace_mode && input.pace_mode !== s.pace_mode) {
      if (s.status !== "draft") throw new MockError("CONFLICT", "The pace can only change before the session starts.");
      s.pace_mode = input.pace_mode;
      if (s.pace_mode === "presenter" && !deckSlides(d, s.deck_id).some((x) => x.type === "join_instructions"))
        addSlide(d, s.deck_id, { type: "join_instructions" }, 0);
    }
    for (const k of ["title", "allow_walkins", "results_hidden", "show_join_strip", "opens_at", "closes_at"] as const)
      if (input[k] !== undefined) (s as unknown as Record<string, unknown>)[k] = input[k];
    s.version += 1;
    return toSession(d, s);
  },
};
