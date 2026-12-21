"use client";

/**
 * Phone answer inputs, one per slide type. Light on purpose (no chart or animation libraries): these run
 * inside WhatsApp's in-app browser on low-end Android phones. Large tap targets, plain inputs.
 */
import dynamic from "next/dynamic";
import { z } from "zod";
import type { ParticipantSlide } from "@/lib/schemas";
import { FormFieldMeta } from "@/lib/schemas/slides";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/** Slide types a participant answers with `AnswerInput` (Q&A, quiz and content slides have their own screens). */
export const RESPONSE_TYPES = new Set([
  "multiple_choice",
  "word_cloud",
  "open_ended",
  "scales",
  "ranking",
  "hundred_points",
  "grid_2x2",
  "guess_number",
  "quick_form",
]);

export type AnswerValue = Record<string, unknown>;
export interface AnswerProps {
  slide: ParticipantSlide;
  value: AnswerValue;
  onChange(v: AnswerValue): void;
}

const RankingDnd = dynamic(() => import("./RankingDnd").then((m) => m.RankingDnd), {
  ssr: false,
  loading: () => <div className="h-40 skeleton rounded-xl" />,
});

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const set = <T,>(v: unknown, d: T) => (v ?? d) as T;

/** Initial value for a slide (empty, or a sensible default for sliders and ranking). */
export function initialAnswer(slide: ParticipantSlide): AnswerValue {
  const s = slide.settings as Record<string, number>;
  switch (slide.type) {
    case "multiple_choice":
      return { option_ids: [] };
    case "word_cloud":
      return { words: [] };
    case "open_ended":
      return { text: "" };
    case "scales":
      return { ratings: {} };
    case "ranking":
      return { order: slide.options.map((o) => o.id) };
    case "hundred_points":
      return { points: Object.fromEntries(slide.options.map((o) => [o.id, 0])) };
    case "grid_2x2": {
      const mid = Math.round((num(s.min, 0) + num(s.max, 10)) / 2);
      return { positions: Object.fromEntries(slide.options.map((o) => [o.id, { x: mid, y: mid }])) };
    }
    case "guess_number":
      return {};
    case "quick_form":
      return { fields: {} };
    default:
      return {};
  }
}

/** How long the chosen answer stays on screen before the form moves to the next question. */
export const AUTO_NEXT_MS = 350;

/**
 * A question answered with one tap: a single choice, or one rating. The forms move to the next question by
 * themselves after that tap. Typed answers, multi-select and several-row questions are not like this: nobody can tell
 * when the person has finished them, so they keep the Next button.
 */
export function isOneTapQuestion(slide: ParticipantSlide): boolean {
  if (slide.type === "multiple_choice") return (slide.settings as { multi_select?: boolean }).multi_select !== true;
  return slide.type === "scales" && slide.options.length === 1;
}

/** True when this is a one-tap question and the value already holds its answer (the tap that completes it). */
export function answeredWithOneTap(slide: ParticipantSlide, v: AnswerValue): boolean {
  if (!isOneTapQuestion(slide)) return false;
  return slide.type === "multiple_choice"
    ? set<string[]>(v.option_ids, []).length === 1
    : Object.keys(set<Record<string, number>>(v.ratings, {})).length === 1;
}

/**
 * Should the Next button be left off this screen? Yes for a required one-tap question that is still waiting for its
 * tap (or is about to move on by itself): the tap IS the way forward. It comes back once the question has an answer
 * and the person returns to it with Back, and it always stays on optional questions (where it works as "skip").
 */
export function hideNextButton(
  slide: ParticipantSlide,
  value: AnswerValue,
  { required, isLast, advancing }: { required: boolean; isLast: boolean; advancing: boolean },
): boolean {
  return required && !isLast && isOneTapQuestion(slide) && (advancing || !answeredWithOneTap(slide, value));
}

/** Cleans the value into the API answer shape, or returns a message saying what is missing. */
export function finishAnswer(slide: ParticipantSlide, v: AnswerValue): { answer: AnswerValue } | { problem: string } {
  const s = slide.settings as Record<string, unknown>;
  switch (slide.type) {
    case "multiple_choice": {
      const ids = set<string[]>(v.option_ids, []);
      return ids.length
        ? { answer: { option_ids: ids } }
        : { problem: s.multi_select ? t("answer.chooseMany") : t("answer.chooseOne") };
    }
    case "word_cloud": {
      const words = set<string[]>(v.words, [])
        .map((w) => w.trim().replace(/\s+/g, " "))
        .filter(Boolean);
      const max = num(s.max_words_per_entry, 3);
      if (words.some((w) => w.split(" ").length > max)) return { problem: t("wc.tooLong", { words: max }) };
      return words.length ? { answer: { words } } : { problem: t("open.placeholder") };
    }
    case "open_ended": {
      const text = String(v.text ?? "").trim();
      return text ? { answer: { text } } : { problem: t("open.placeholder") };
    }
    case "scales": {
      const ratings = set<Record<string, number>>(v.ratings, {});
      const n = Object.keys(ratings).length;
      if (!n || (s.required && n < slide.options.length)) return { problem: t("scale.rateAll") };
      return { answer: { ratings } };
    }
    case "ranking":
      return { answer: { order: set<string[]>(v.order, []) } };
    case "hundred_points": {
      const points = set<Record<string, number>>(v.points, {});
      const sum = Object.values(points).reduce((a, b) => a + b, 0);
      return sum === 100
        ? { answer: { points } }
        : { problem: sum < 100 ? t("points.left", { n: 100 - sum }) : t("points.over", { n: sum - 100 }) };
    }
    case "grid_2x2":
      return { answer: { positions: v.positions } };
    case "guess_number":
      return typeof v.value === "number" && Number.isFinite(v.value)
        ? { answer: { value: v.value } }
        : { problem: t("guess.label", { min: num(s.min, 0), max: num(s.max, 100) }) };
    case "quick_form": {
      // typed text is trimmed first: a phone's autofill often adds a trailing space, and a name of only spaces is empty
      const fields = Object.fromEntries(
        Object.entries(set<Record<string, unknown>>(v.fields, {})).map(([id, x]) => [
          id,
          typeof x === "string" ? x.trim() : x,
        ]),
      );
      for (const o of slide.options) {
        const m = FormFieldMeta.safeParse(o.meta);
        const val = fields[o.id];
        if (
          m.success &&
          m.data.required &&
          (val === undefined || val === "" || (m.data.field_type === "checkbox" && val !== true))
        )
          return { problem: `${o.label}: ${t("form.required")}` };
        // stop here rather than move on: the server would refuse it later and the details would be lost
        if (
          m.success &&
          m.data.field_type === "email" &&
          typeof val === "string" &&
          val &&
          !z.email().safeParse(val).success
        )
          return { problem: `${o.label}: ${t("form.badEmail")}` };
      }
      const clean = Object.fromEntries(Object.entries(fields).filter(([, x]) => x !== "" && x !== undefined));
      return { answer: { fields: clean } };
    }
    default:
      return { problem: "" };
  }
}

export function AnswerInput(props: AnswerProps) {
  switch (props.slide.type) {
    case "multiple_choice":
      return <Choice {...props} />;
    case "word_cloud":
      return <Words {...props} />;
    case "open_ended":
      return <Open {...props} />;
    case "scales":
      return <Scales {...props} />;
    case "ranking":
      return <RankingDnd {...props} />;
    case "hundred_points":
      return <Points {...props} />;
    case "grid_2x2":
      return <Grid {...props} />;
    case "guess_number":
      return <Guess {...props} />;
    case "quick_form":
      return <Form {...props} />;
    default:
      return null;
  }
}

function Choice({ slide, value, onChange }: AnswerProps) {
  const s = slide.settings as { multi_select?: boolean; max_selections?: number | null };
  const chosen = set<string[]>(value.option_ids, []);
  const multi = !!s.multi_select;
  const max = multi ? (s.max_selections ?? slide.options.length) : 1;
  function toggle(id: string) {
    if (!multi) return onChange({ option_ids: [id] });
    if (chosen.includes(id)) onChange({ option_ids: chosen.filter((x) => x !== id) });
    else if (chosen.length < max) onChange({ option_ids: [...chosen, id] });
  }
  return (
    <fieldset>
      <legend className="mb-3 text-sm text-ink-600">
        {multi
          ? s.max_selections
            ? t("answer.chooseUpTo", { n: s.max_selections })
            : t("answer.chooseMany")
          : t("answer.chooseOne")}
      </legend>
      <div className="space-y-3">
        {slide.options.map((o) => {
          const on = chosen.includes(o.id);
          return (
            <label
              key={o.id}
              className={cn(
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl bg-white px-4 py-3 text-lg ring-2 transition-colors",
                on ? "bg-brand-50 ring-brand-500" : "ring-ink-200",
              )}
            >
              <input
                type={multi ? "checkbox" : "radio"}
                name={`q-${slide.id}`}
                className="size-5 shrink-0 accent-brand-500"
                checked={on}
                onChange={() => toggle(o.id)}
              />
              {o.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={o.image_url} alt="" className="size-12 rounded-lg object-cover" loading="lazy" />
              )}
              <span className="flex-1">{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Words({ slide, value, onChange }: AnswerProps) {
  const s = slide.settings as { max_entries?: number; max_words_per_entry?: number };
  const n = num(s.max_entries, 3);
  const maxWords = num(s.max_words_per_entry, 3);
  const words = set<string[]>(value.words, []);
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-600">{t("wc.hint", { words: maxWords })}</p>
      {Array.from({ length: n }, (_, i) => {
        const w = words[i] ?? "";
        const tooLong = w.trim() && w.trim().split(/\s+/).length > maxWords;
        return (
          <div key={i}>
            <input
              aria-label={t("wc.placeholder", { n: i + 1 })}
              placeholder={t("wc.placeholder", { n: i + 1 })}
              maxLength={60}
              autoCapitalize="sentences"
              value={w}
              onChange={(e) => {
                const next = [...words];
                next[i] = e.target.value;
                onChange({ words: next });
              }}
              className={cn(
                "h-14 w-full rounded-xl bg-white px-4 text-lg ring-2 focus:ring-brand-500 focus:outline-none",
                tooLong ? "ring-danger-600" : "ring-ink-200",
              )}
            />
            {tooLong && <p className="mt-1 text-sm text-danger-700">{t("wc.tooLong", { words: maxWords })}</p>}
          </div>
        );
      })}
    </div>
  );
}

function Open({ slide, value, onChange }: AnswerProps) {
  const limit = num((slide.settings as { char_limit?: number }).char_limit, 250);
  const text = String(value.text ?? "");
  return (
    <div>
      <textarea
        aria-label={slide.title}
        placeholder={t("open.placeholder")}
        maxLength={limit}
        rows={5}
        value={text}
        onChange={(e) => onChange({ text: e.target.value })}
        className="w-full rounded-xl bg-white p-4 text-lg ring-2 ring-ink-200 focus:ring-brand-500 focus:outline-none"
      />
      <p className="mt-1 text-right text-sm text-ink-500">{t("open.left", { n: limit - text.length })}</p>
    </div>
  );
}

function Scales({ slide, value, onChange }: AnswerProps) {
  const s = slide.settings as { min?: number; max?: number; min_label?: string; max_label?: string };
  const min = num(s.min, 1);
  const max = num(s.max, 5);
  const ratings = set<Record<string, number>>(value.ratings, {});
  const values = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div className="space-y-5">
      {slide.options.map((o) => (
        <fieldset key={o.id} className="rounded-xl bg-white p-3 ring-1 ring-ink-200">
          <legend className="sr-only">{o.label}</legend>
          {/* a lone rating is already named by the question above it, so its label is not repeated */}
          {slide.options.length > 1 && (
            <p aria-hidden className="mb-2 font-medium text-navy-900">
              {o.label}
            </p>
          )}
          <div
            className={cn("grid gap-1.5", values.length > 6 ? "grid-cols-6" : "")}
            style={values.length <= 6 ? { gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` } : undefined}
          >
            {values.map((v) => {
              const on = ratings[o.id] === v;
              return (
                <label
                  key={v}
                  className={cn(
                    "grid h-12 cursor-pointer place-items-center rounded-lg text-lg font-semibold ring-1",
                    on ? "bg-brand-500 text-white ring-brand-500" : "bg-ink-50 text-navy-900 ring-ink-200",
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`${slide.id}-${o.id}`}
                    checked={on}
                    onChange={() => onChange({ ratings: { ...ratings, [o.id]: v } })}
                  />
                  {v}
                </label>
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-xs text-ink-500">
            <span>{s.min_label}</span>
            <span>{s.max_label}</span>
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function Points({ slide, value, onChange }: AnswerProps) {
  const points = set<Record<string, number>>(value.points, {});
  const used = Object.values(points).reduce((a, b) => a + b, 0);
  const setP = (id: string, v: number) =>
    onChange({ points: { ...points, [id]: Math.max(0, Math.min(100, Math.round(v))) } });
  return (
    <div className="space-y-3">
      <p
        className={cn(
          "rounded-lg px-3 py-2 text-center font-semibold",
          used === 100
            ? "bg-green-50 text-green-800"
            : used > 100
              ? "bg-danger-50 text-danger-700"
              : "bg-amber-50 text-amber-900",
        )}
      >
        {used === 100
          ? t("points.done")
          : used < 100
            ? t("points.left", { n: 100 - used })
            : t("points.over", { n: used - 100 })}
      </p>
      {slide.options.map((o) => (
        <div key={o.id} className="flex items-center gap-2 rounded-xl bg-white p-3 ring-1 ring-ink-200">
          <span className="flex-1 font-medium">{o.label}</span>
          <button
            type="button"
            aria-label={`− 10 ${o.label}`}
            className="size-11 rounded-lg bg-ink-100 text-xl"
            onClick={() => setP(o.id, (points[o.id] ?? 0) - 10)}
          >
            −
          </button>
          <input
            aria-label={o.label}
            inputMode="numeric"
            value={String(points[o.id] ?? 0)}
            onChange={(e) => setP(o.id, Number(e.target.value.replace(/\D/g, "") || 0))}
            className="h-11 w-16 rounded-lg text-center text-lg ring-1 ring-ink-300"
          />
          <button
            type="button"
            aria-label={`+ 10 ${o.label}`}
            className="size-11 rounded-lg bg-ink-100 text-xl"
            onClick={() => setP(o.id, (points[o.id] ?? 0) + 10)}
          >
            +
          </button>
        </div>
      ))}
    </div>
  );
}

function Grid({ slide, value, onChange }: AnswerProps) {
  const s = slide.settings as Record<string, string | number>;
  const min = num(s.min, 0);
  const max = num(s.max, 10);
  const pos = set<Record<string, { x: number; y: number }>>(value.positions, {});
  const setAxis = (id: string, axis: "x" | "y", v: number) =>
    onChange({ positions: { ...pos, [id]: { ...(pos[id] ?? { x: min, y: min }), [axis]: v } } });
  return (
    <div className="space-y-4">
      {slide.options.map((o) => (
        <div key={o.id} className="rounded-xl bg-white p-3 ring-1 ring-ink-200">
          <p className="mb-2 font-medium text-navy-900">{o.label}</p>
          {(["x", "y"] as const).map((axis) => (
            <label key={axis} className="block text-sm text-ink-600">
              {t(axis === "x" ? "grid.across" : "grid.up", { label: String(s[`${axis}_label`] ?? axis) })}:{" "}
              <strong className="text-navy-900">{pos[o.id]?.[axis] ?? min}</strong>
              <input
                type="range"
                min={min}
                max={max}
                step={1}
                value={pos[o.id]?.[axis] ?? min}
                onChange={(e) => setAxis(o.id, axis, Number(e.target.value))}
                className="mt-1 h-8 w-full accent-brand-500"
              />
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

function Guess({ slide, value, onChange }: AnswerProps) {
  const s = slide.settings as { min?: number; max?: number; step?: number };
  const min = num(s.min, 0);
  const max = num(s.max, 100);
  const step = num(s.step, 1);
  const v = typeof value.value === "number" ? value.value : undefined;
  return (
    <div className="space-y-3">
      <label className="block text-sm text-ink-600" htmlFor={`g-${slide.id}`}>
        {t("guess.label", { min, max })}
      </label>
      <input
        id={`g-${slide.id}`}
        inputMode="decimal"
        value={v === undefined ? "" : String(v)}
        onChange={(e) => {
          const n = Number(e.target.value);
          onChange(e.target.value === "" || !Number.isFinite(n) ? {} : { value: Math.min(max, Math.max(min, n)) });
        }}
        className="h-16 w-full rounded-xl bg-white text-center font-heading text-3xl font-bold ring-2 ring-ink-200 focus:ring-brand-500 focus:outline-none"
      />
      <input
        type="range"
        aria-label={t("guess.label", { min, max })}
        min={min}
        max={max}
        step={step}
        value={v ?? (min + max) / 2}
        onChange={(e) => onChange({ value: Number(e.target.value) })}
        className="h-8 w-full accent-brand-500"
      />
    </div>
  );
}

function Form({ slide, value, onChange }: AnswerProps) {
  const fields = set<Record<string, string | number | boolean>>(value.fields, {});
  const setF = (id: string, v: string | number | boolean) => onChange({ fields: { ...fields, [id]: v } });
  return (
    <div className="space-y-4">
      {slide.options.map((o) => {
        const m = FormFieldMeta.parse(o.meta ?? {});
        const id = `f-${o.id}`;
        const label = (
          <label htmlFor={id} className="mb-1 block font-medium text-navy-900">
            {o.label}
            {m.required && <span className="text-danger-600"> *</span>}
          </label>
        );
        const cls =
          "h-13 w-full rounded-xl bg-white px-4 text-lg ring-2 ring-ink-200 focus:outline-none focus:ring-brand-500";
        if (m.field_type === "checkbox")
          return (
            <label key={o.id} className="flex min-h-12 items-center gap-3 rounded-xl bg-white px-4 ring-1 ring-ink-200">
              <input
                id={id}
                type="checkbox"
                className="size-5 accent-brand-500"
                checked={fields[o.id] === true}
                onChange={(e) => setF(o.id, e.target.checked)}
              />
              <span>
                {o.label}
                {m.required && <span className="text-danger-600"> *</span>}
              </span>
            </label>
          );
        if (m.field_type === "dropdown")
          return (
            <div key={o.id}>
              {label}
              <select
                id={id}
                className={cls}
                value={String(fields[o.id] ?? "")}
                onChange={(e) => setF(o.id, e.target.value)}
              >
                <option value="">{t("form.choose")}</option>
                {m.choices
                  .filter((c) => c.trim())
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
            </div>
          );
        return (
          <div key={o.id}>
            {label}
            <input
              id={id}
              type={m.field_type === "email" ? "email" : "text"}
              inputMode={m.field_type === "number" ? "decimal" : m.field_type === "email" ? "email" : "text"}
              placeholder={m.placeholder}
              className={cls}
              value={String(fields[o.id] ?? "")}
              onChange={(e) => {
                if (m.field_type !== "number") return setF(o.id, e.target.value);
                const n = Number(e.target.value);
                setF(o.id, e.target.value === "" ? "" : Number.isFinite(n) ? n : e.target.value);
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
