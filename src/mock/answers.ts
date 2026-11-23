/**
 * Answer validation and response_items building. The real backend must apply the same checks
 * (BACKEND-RULES.md §Answers).
 */
import { z } from "zod";
import { ANSWER_SCHEMAS, FormFieldMeta, getSettings, isResponseType, type ResponseSlideType } from "@/lib/schemas";
import { containsProfanity, normaliseText, wordCloudEntry } from "@/lib/rules/text";
import type { SlideOptionRow, SlideRow } from "./db";

export interface ItemDraft {
  slide_option_id: string | null;
  value_number: number | null;
  value_text: string | null;
  dimension: "x" | "y" | null;
}

export type AnswerCheck =
  | { ok: true; answer: Record<string, unknown>; items: ItemDraft[]; flagged_profanity: boolean }
  | { ok: false; message: string };

const fail = (message: string): AnswerCheck => ({ ok: false, message });

export function checkAnswer(slide: SlideRow, options: SlideOptionRow[], raw: unknown): AnswerCheck {
  if (!isResponseType(slide.type)) return fail("This slide does not take answers.");
  const type = slide.type as ResponseSlideType;
  const parsed = ANSWER_SCHEMAS[type].safeParse(raw);
  if (!parsed.success) return fail(z.prettifyError(parsed.error));
  const ofKind = (kind: SlideOptionRow["kind"]) => options.filter((o) => o.kind === kind);
  const ok = (answer: Record<string, unknown>, items: ItemDraft[], flagged = false): AnswerCheck => ({
    ok: true,
    answer,
    items,
    flagged_profanity: flagged,
  });
  const item = (p: Partial<ItemDraft>): ItemDraft => ({
    slide_option_id: null,
    value_number: null,
    value_text: null,
    dimension: null,
    ...p,
  });

  switch (type) {
    case "multiple_choice":
    case "quiz_select": {
      const a = parsed.data as { option_ids: string[] };
      const valid = new Set(ofKind("option").map((o) => o.id));
      const ids = [...new Set(a.option_ids)];
      if (ids.some((id) => !valid.has(id))) return fail("Unknown option.");
      if (type === "multiple_choice") {
        const s = getSettings("multiple_choice", slide.settings);
        if (!s.multi_select && ids.length > 1) return fail("Choose one option.");
        if (s.multi_select && s.max_selections && ids.length > s.max_selections)
          return fail(`Choose up to ${s.max_selections} options.`);
      } else {
        const correctCount = ofKind("option").filter((o) => o.is_correct).length;
        if (correctCount <= 1 && ids.length > 1) return fail("Choose one answer.");
      }
      return ok(
        { option_ids: ids },
        ids.map((id) => item({ slide_option_id: id })),
      );
    }
    case "word_cloud": {
      const s = getSettings("word_cloud", slide.settings);
      const words: string[] = [];
      for (const w of (parsed.data as { words: string[] }).words) {
        const entry = wordCloudEntry(w, s.max_words_per_entry);
        if (!entry) return fail(`Use up to ${s.max_words_per_entry} words per entry.`);
        words.push(entry);
      }
      if (words.length > s.max_entries) return fail(`You can send up to ${s.max_entries} entries.`);
      const flagged = s.profanity_filter && words.some(containsProfanity);
      return ok(
        { words },
        words.map((w) => item({ value_text: normaliseText(w) })),
        flagged,
      );
    }
    case "open_ended": {
      const s = getSettings("open_ended", slide.settings);
      const text = (parsed.data as { text: string }).text.trim();
      if (text.length > s.char_limit) return fail(`Keep it under ${s.char_limit} characters.`);
      return ok({ text }, [item({ value_text: text })]);
    }
    case "quiz_type_answer": {
      const s = getSettings("quiz_type_answer", slide.settings);
      const text = (parsed.data as { text: string }).text.trim();
      if (text.length > s.max_length) return fail(`Keep it under ${s.max_length} characters.`);
      return ok({ text }, [item({ value_text: normaliseText(text) })]);
    }
    case "scales": {
      const s = getSettings("scales", slide.settings);
      const ratings = (parsed.data as { ratings: Record<string, number> }).ratings;
      const statements = ofKind("statement");
      const valid = new Set(statements.map((o) => o.id));
      const entries = Object.entries(ratings);
      if (entries.length === 0) return fail("Rate at least one statement.");
      for (const [id, v] of entries) {
        if (!valid.has(id)) return fail("Unknown statement.");
        if (v < s.min || v > s.max) return fail(`Ratings go from ${s.min} to ${s.max}.`);
      }
      if (s.required && entries.length < statements.length) return fail("Please rate every statement.");
      return ok(
        { ratings },
        entries.map(([id, v]) => item({ slide_option_id: id, value_number: v })),
      );
    }
    case "ranking": {
      const order = (parsed.data as { order: string[] }).order;
      const all = ofKind("option").map((o) => o.id);
      if (order.length !== all.length || new Set(order).size !== all.length || order.some((id) => !all.includes(id)))
        return fail("Rank every item exactly once.");
      return ok(
        { order },
        order.map((id, i) => item({ slide_option_id: id, value_number: i + 1 })),
      );
    }
    case "hundred_points": {
      const points = (parsed.data as { points: Record<string, number> }).points;
      const valid = new Set(ofKind("option").map((o) => o.id));
      const entries = Object.entries(points);
      if (entries.some(([id]) => !valid.has(id))) return fail("Unknown option.");
      const sum = entries.reduce((t, [, v]) => t + v, 0);
      if (sum !== 100) return fail(`Use exactly 100 points (you used ${sum}).`);
      return ok(
        { points },
        entries.filter(([, v]) => v > 0).map(([id, v]) => item({ slide_option_id: id, value_number: v })),
      );
    }
    case "grid_2x2": {
      const s = getSettings("grid_2x2", slide.settings);
      const positions = (parsed.data as { positions: Record<string, { x: number; y: number }> }).positions;
      const valid = new Set(ofKind("option").map((o) => o.id));
      const entries = Object.entries(positions);
      if (entries.length === 0) return fail("Place at least one item.");
      const items: ItemDraft[] = [];
      for (const [id, p] of entries) {
        if (!valid.has(id)) return fail("Unknown item.");
        if (p.x < s.min || p.x > s.max || p.y < s.min || p.y > s.max) return fail("Position is outside the grid.");
        items.push(item({ slide_option_id: id, value_number: p.x, dimension: "x" }));
        items.push(item({ slide_option_id: id, value_number: p.y, dimension: "y" }));
      }
      return ok({ positions }, items);
    }
    case "guess_number": {
      const s = getSettings("guess_number", slide.settings);
      const value = (parsed.data as { value: number }).value;
      if (value < s.min || value > s.max) return fail(`Enter a number from ${s.min} to ${s.max}.`);
      return ok({ value }, [item({ value_number: value })]);
    }
    case "quick_form": {
      const fields = (parsed.data as { fields: Record<string, string | number | boolean> }).fields;
      const defs = ofKind("form_field");
      const byId = new Map(defs.map((d) => [d.id, d]));
      const items: ItemDraft[] = [];
      for (const [id, v] of Object.entries(fields)) {
        const def = byId.get(id);
        if (!def) return fail("Unknown field.");
        const meta = FormFieldMeta.parse(def.meta ?? {});
        if (meta.field_type === "number" && typeof v !== "number") return fail(`${def.label}: enter a number.`);
        if (meta.field_type === "checkbox" && typeof v !== "boolean") return fail(`${def.label}: tick or untick.`);
        if (meta.field_type === "email" && !z.email().safeParse(v).success)
          return fail(`${def.label}: enter a valid email.`);
        if (meta.field_type === "dropdown" && !meta.choices.includes(String(v)))
          return fail(`${def.label}: choose from the list.`);
        items.push(
          typeof v === "number"
            ? item({ slide_option_id: id, value_number: v })
            : item({ slide_option_id: id, value_text: String(v) }),
        );
      }
      for (const d of defs) {
        const meta = FormFieldMeta.parse(d.meta ?? {});
        const v = fields[d.id];
        if (meta.required && (v === undefined || v === "" || (meta.field_type === "checkbox" && v !== true)))
          return fail(`${d.label} is required.`);
      }
      return ok({ fields }, items);
    }
  }
}
