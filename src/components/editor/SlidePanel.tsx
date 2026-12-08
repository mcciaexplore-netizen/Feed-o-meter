"use client";

import { useId, useState } from "react";
import { mediaApi } from "@/lib/api";
import { SlideLayout, isInteractiveType, isQuizType, type SlideType } from "@/lib/schemas";
import { FormFieldMeta, FormFieldType } from "@/lib/schemas/slides";
import { OPTION_RULES, SLIDE_TYPE_GROUPS, SLIDE_TYPE_LABELS, quizOptionMeta } from "@/lib/slides/defaults";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField, TextAreaField, TextField, Toggle } from "@/components/ui/Field";
import { ImageField } from "@/components/admin/ImageField";
import { QUIZ_COLOR_CLASSES, QuizShape, type QuizColor, type QuizShapeName } from "@/components/slides/QuizShape";
import { QUESTION_FIELDS, TEXT_FIELDS, TIME_LIMITS, TYPE_FIELDS, type FieldSpec } from "./fields";
import { newKey, type DraftOption, type DraftSlide } from "./useDeckEditor";

const LAYOUT_LABEL: Record<SlideLayout, string> = {
  default: "No image",
  image_left: "Image on the left",
  image_right: "Image on the right",
  image_background: "Image as background",
};

export function SlidePanel({
  slide,
  onChange,
  onChangeType,
  locked,
}: {
  slide: DraftSlide;
  onChange(patch: Partial<DraftSlide> | ((s: DraftSlide) => Partial<DraftSlide>)): void;
  onChangeType(): void;
  locked: boolean;
}) {
  const text = TEXT_FIELDS[slide.type] ?? (isInteractiveType(slide.type) ? QUESTION_FIELDS : { title: "Title" });
  const setSetting = (key: string, value: unknown) => onChange((s) => ({ settings: { ...s.settings, [key]: value } }));
  const fields = (TYPE_FIELDS[slide.type] ?? []).filter((f) => !f.when || f.when(slide.settings));
  const isJoin = slide.type === "join_instructions";

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Slide type</p>
            <p className="font-semibold text-navy-900">{SLIDE_TYPE_LABELS[slide.type]}</p>
          </div>
          {!isJoin && (
            <Button
              size="sm"
              variant="secondary"
              onClick={onChangeType}
              disabled={locked}
              title={locked ? "This slide already has answers" : undefined}
            >
              Change type
            </Button>
          )}
        </div>
        {isJoin && (
          <p className="text-sm text-ink-500">
            Added automatically. Shows the join code, link and QR code on the screen. Phones skip it.
          </p>
        )}
      </section>

      <section className="space-y-4">
        {text.title !== undefined && (
          <TextAreaField
            label={text.title}
            value={slide.title}
            onChange={(e) => onChange({ title: e.target.value })}
            className="min-h-16"
            maxLength={300}
          />
        )}
        {text.description !== undefined && (
          <TextAreaField
            label={text.description}
            value={slide.description ?? ""}
            onChange={(e) => onChange({ description: e.target.value || null })}
            className={"descriptionLong" in text && text.descriptionLong ? "min-h-32" : "min-h-16"}
          />
        )}
      </section>

      <OptionsEditor slide={slide} onChange={onChange} locked={locked} />

      {slide.type === "bullets" && (
        <ListEditor
          label="Points"
          items={(slide.settings.items as string[] | undefined) ?? []}
          onChange={(items) => setSetting("items", items)}
          noun="point"
          max={12}
        />
      )}

      {isQuizType(slide.type) && (
        <SelectField
          label="Time limit"
          value={slide.time_limit_sec ?? 20}
          onChange={(e) => onChange({ time_limit_sec: Number(e.target.value) })}
        >
          {TIME_LIMITS.map((s) => (
            <option key={s} value={s}>
              {s} seconds
            </option>
          ))}
        </SelectField>
      )}

      {fields.length > 0 && (
        <section className="space-y-4">
          <h3 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Settings</h3>
          {fields.map((f) => (
            <SettingField key={f.key} spec={f} value={slide.settings[f.key]} onChange={(v) => setSetting(f.key, v)} />
          ))}
        </section>
      )}

      {!isJoin && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Image</h3>
          <ImageField
            label={slide.type === "image" ? "Image" : "Slide image"}
            value={slide.image_url}
            onChange={(url) =>
              onChange((s) => ({
                image_url: url,
                layout: url ? (s.layout === "default" && s.type !== "image" ? "image_right" : s.layout) : "default",
              }))
            }
          />
          {slide.image_url && slide.type !== "image" && (
            <SelectField
              label="Image position"
              value={slide.layout}
              onChange={(e) => onChange({ layout: e.target.value as SlideLayout })}
            >
              {SlideLayout.options
                .filter((l) => l !== "default")
                .map((l) => (
                  <option key={l} value={l}>
                    {LAYOUT_LABEL[l]}
                  </option>
                ))}
            </SelectField>
          )}
        </section>
      )}

      <TextAreaField
        label="Speaker notes"
        hint="Only you see these, in the presenter view on your laptop."
        value={slide.speaker_notes ?? ""}
        onChange={(e) => onChange({ speaker_notes: e.target.value || null })}
        className="min-h-20"
      />
    </div>
  );
}

function SettingField({ spec, value, onChange }: { spec: FieldSpec; value: unknown; onChange(v: unknown): void }) {
  if (spec.kind === "bool") return <Toggle label={spec.label} hint={spec.hint} checked={!!value} onChange={onChange} />;
  if (spec.kind === "select")
    return (
      <SelectField
        label={spec.label}
        hint={spec.hint}
        value={String(value ?? "")}
        onChange={(e) => {
          const opt = spec.options!.find((o) => String(o.value) === e.target.value)!;
          onChange(opt.value);
        }}
      >
        {spec.options!.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </SelectField>
    );
  if (spec.kind === "text")
    return (
      <TextField
        label={spec.label}
        hint={spec.hint}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  return <NumberField spec={spec} value={value as number | null | undefined} onChange={onChange} />;
}

/** Number input that lets people type freely and only saves valid numbers. Remounts per slide and type. */
function NumberField({
  spec,
  value,
  onChange,
}: {
  spec: FieldSpec;
  value: number | null | undefined;
  onChange(v: number | null): void;
}) {
  const [text, setText] = useState(value === null || value === undefined ? "" : String(value));
  const [error, setError] = useState<string | undefined>();
  return (
    <TextField
      label={spec.label}
      hint={spec.hint}
      error={error}
      inputMode={spec.kind === "int" ? "numeric" : "decimal"}
      value={text}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (t.trim() === "") {
          if (spec.nullable) {
            setError(undefined);
            onChange(null);
          } else setError("Enter a number");
          return;
        }
        const n = Number(t);
        if (!Number.isFinite(n) || (spec.kind === "int" && !Number.isInteger(n)))
          return setError(spec.kind === "int" ? "Enter a whole number" : "Enter a number");
        if (spec.min !== undefined && n < spec.min) return setError(`At least ${spec.min}`);
        if (spec.max !== undefined && n > spec.max) return setError(`At most ${spec.max}`);
        setError(undefined);
        onChange(n);
      }}
    />
  );
}

function OptionsEditor({
  slide,
  onChange,
  locked,
}: {
  slide: DraftSlide;
  onChange(patch: Partial<DraftSlide> | ((s: DraftSlide) => Partial<DraftSlide>)): void;
  locked: boolean;
}) {
  const rule = OPTION_RULES[slide.type];
  if (!rule) return null;
  const opts = slide.options;
  const setOpts = (fn: (o: DraftOption[]) => DraftOption[]) => onChange((s) => ({ options: fn(s.options) }));
  const patchOpt = (key: string, p: Partial<DraftOption>) =>
    setOpts((all) => all.map((o) => (o.key === key ? { ...o, ...p } : o)));
  const move = (i: number, d: -1 | 1) =>
    setOpts((all) => {
      const next = [...all];
      const [x] = next.splice(i, 1);
      next.splice(i + d, 0, x!);
      return next;
    });
  const title = {
    option:
      slide.type === "quiz_select"
        ? "Answers"
        : slide.type === "ranking" || slide.type === "grid_2x2"
          ? "Items"
          : "Options",
    statement: "Statements to rate",
    form_field: "Fields",
    accepted_answer: "Accepted answers",
  }[rule.kind];
  const add = () =>
    setOpts((all) => [
      ...all,
      {
        key: newKey(),
        label: "",
        image_url: null,
        is_correct: false,
        meta:
          rule.kind === "form_field"
            ? { field_type: "text", required: false, choices: [], placeholder: "" }
            : slide.type === "quiz_select"
              ? quizOptionMeta(all.length)
              : {},
      },
    ]);

  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">{title}</h3>
      {slide.type === "quiz_select" && (
        <p className="text-sm text-ink-500">
          Tick the correct answer. Tick more than one if several are correct: players must pick all of them.
        </p>
      )}
      {slide.type === "quiz_type_answer" && (
        <p className="text-sm text-ink-500">Any of these counts as correct. Case and extra spaces are ignored.</p>
      )}
      {locked && (
        <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          This slide has answers. You can reword options, but not remove them.
        </p>
      )}
      <ol className="space-y-2">
        {opts.map((o, i) => (
          <li key={o.key} className="rounded-lg bg-ink-50 p-2 ring-1 ring-ink-200">
            <div className="flex items-center gap-2">
              {slide.type === "quiz_select" ? (
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-md",
                    QUIZ_COLOR_CLASSES[(o.meta.color as QuizColor) ?? "blue"],
                  )}
                >
                  <QuizShape shape={(o.meta.shape as QuizShapeName) ?? "circle"} className="size-4" />
                </span>
              ) : (
                <span className="w-6 shrink-0 text-center text-sm font-semibold text-ink-500">{i + 1}</span>
              )}
              <input
                aria-label={`${rule.noun} ${i + 1}`}
                value={o.label}
                maxLength={300}
                onChange={(e) => patchOpt(o.key, { label: e.target.value })}
                placeholder={
                  rule.kind === "form_field"
                    ? "Field label, e.g. Employee code"
                    : `${rule.noun[0]!.toUpperCase()}${rule.noun.slice(1)} ${i + 1}`
                }
                className="h-9 min-w-0 flex-1 rounded-md bg-white px-2.5 text-sm ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
              {slide.type === "quiz_select" && (
                <label className="flex shrink-0 items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-500"
                    checked={o.is_correct}
                    onChange={(e) => patchOpt(o.key, { is_correct: e.target.checked })}
                  />
                  Correct
                </label>
              )}
              <div className="flex shrink-0">
                <IconButton label={`Move ${rule.noun} ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </IconButton>
                <IconButton
                  label={`Move ${rule.noun} ${i + 1} down`}
                  disabled={i === opts.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </IconButton>
                <IconButton
                  label={`Remove ${rule.noun} ${i + 1}`}
                  disabled={opts.length <= rule.min || (locked && !!o.id)}
                  onClick={() => setOpts((all) => all.filter((x) => x.key !== o.key))}
                >
                  ✕
                </IconButton>
              </div>
            </div>
            {slide.type === "multiple_choice" && (
              <OptionImage option={o} onChange={(url) => patchOpt(o.key, { image_url: url })} />
            )}
            {rule.kind === "form_field" && (
              <FormFieldEditor option={o} onChange={(meta) => patchOpt(o.key, { meta })} />
            )}
          </li>
        ))}
      </ol>
      <Button size="sm" variant="secondary" onClick={add} disabled={opts.length >= rule.max}>
        Add {rule.noun}
      </Button>
      {opts.length >= rule.max && (
        <p className="text-xs text-ink-500">
          Up to {rule.max} {rule.noun}s.
        </p>
      )}
    </section>
  );
}

function IconButton({
  label,
  children,
  ...rest
}: {
  label: string;
  children: string;
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-md text-sm text-ink-600 hover:bg-white disabled:opacity-30"
      {...rest}
    >
      {children}
    </button>
  );
}

function OptionImage({ option, onChange }: { option: DraftOption; onChange(url: string | null): void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-2 flex items-center gap-2 pl-8 text-sm">
      {option.image_url ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={option.image_url} alt="" className="size-10 rounded object-cover ring-1 ring-ink-200" />
          <button type="button" className="text-ink-600 underline" onClick={() => onChange(null)}>
            Remove image
          </button>
        </>
      ) : (
        <label htmlFor={id} className="cursor-pointer text-brand-600 underline">
          {busy ? "Uploading…" : "Add image"}
        </label>
      )}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          setError(null);
          try {
            onChange((await mediaApi.upload(f)).url);
          } catch {
            setError("Upload failed");
          } finally {
            setBusy(false);
          }
        }}
      />
      {error && <span className="text-danger-700">{error}</span>}
    </div>
  );
}

function FormFieldEditor({ option, onChange }: { option: DraftOption; onChange(meta: Record<string, unknown>): void }) {
  const m = FormFieldMeta.parse(option.meta ?? {});
  const set = (p: Partial<typeof m>) => onChange({ ...m, ...p });
  const label: Record<(typeof FormFieldType.options)[number], string> = {
    text: "Text",
    number: "Number",
    email: "Email",
    dropdown: "Dropdown",
    checkbox: "Tick box",
  };
  return (
    <div className="mt-2 grid gap-2 pl-8 sm:grid-cols-2">
      <SelectField
        label="Answer type"
        value={m.field_type}
        onChange={(e) => set({ field_type: e.target.value as typeof m.field_type })}
      >
        {FormFieldType.options.map((t) => (
          <option key={t} value={t}>
            {label[t]}
          </option>
        ))}
      </SelectField>
      <div className="flex items-end pb-2">
        <Toggle label="Required" checked={m.required} onChange={(v) => set({ required: v })} />
      </div>
      {m.field_type === "dropdown" && (
        <TextField
          wrapperClassName="sm:col-span-2"
          label="Choices"
          hint="Separate with commas"
          value={m.choices.join(", ")}
          onChange={(e) => set({ choices: e.target.value.split(",").map((c) => c.trimStart()) })}
        />
      )}
    </div>
  );
}

function ListEditor({
  label,
  items,
  onChange,
  noun,
  max,
}: {
  label: string;
  items: string[];
  onChange(items: string[]): void;
  noun: string;
  max: number;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-ink-500 uppercase">{label}</h3>
      <ol className="space-y-2">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-6 text-center text-sm text-ink-500">•</span>
            <input
              aria-label={`${noun} ${i + 1}`}
              value={it}
              onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
              className="h-9 flex-1 rounded-md px-2.5 text-sm ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
            <IconButton label={`Remove ${noun} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
              ✕
            </IconButton>
          </li>
        ))}
      </ol>
      <Button size="sm" variant="secondary" disabled={items.length >= max} onClick={() => onChange([...items, ""])}>
        Add {noun}
      </Button>
    </section>
  );
}

const TYPE_HINT: Partial<Record<SlideType, string>> = {
  multiple_choice: "Pick one or more options",
  scales: "Rate statements, e.g. 1 to 5",
  open_ended: "Free text answers",
  word_cloud: "Short words, grouped",
  ranking: "Drag options into order",
  qna: "Questions from the audience",
  hundred_points: "Split 100 points",
  grid_2x2: "Place items on two axes",
  guess_number: "Guess a number",
  quick_form: "Short form fields",
  quiz_select: "Timed, with points",
  quiz_type_answer: "Type the answer, timed",
  leaderboard: "Top players so far",
};

export function TypePicker({
  current,
  onPick,
  onClose,
  title,
}: {
  current?: SlideType;
  onPick(t: SlideType): void;
  onClose(): void;
  title: string;
}) {
  return (
    <Dialog open onClose={onClose} title={title} className="max-w-3xl">
      <div className="space-y-5">
        {SLIDE_TYPE_GROUPS.map((g) => (
          <div key={g.title}>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">{g.title}</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {g.types.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onPick(t)}
                  aria-current={t === current || undefined}
                  className={cn(
                    "rounded-lg p-3 text-left ring-1 hover:bg-brand-50 hover:ring-brand-500",
                    t === current ? "bg-green-50 ring-2 ring-brand-500" : "ring-ink-200",
                  )}
                >
                  <span className="block text-sm font-semibold text-navy-900">{SLIDE_TYPE_LABELS[t]}</span>
                  {TYPE_HINT[t] && <span className="block text-xs text-ink-500">{TYPE_HINT[t]}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
