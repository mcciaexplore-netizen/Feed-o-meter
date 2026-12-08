"use client";

/**
 * Live results on the projector / presenter view. Sizes in cqw (inside a SlideFrame).
 * Never shows participant names except where the results data carries them (leaderboard display names,
 * author_name when the slide allows it).
 */
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { SlideResults } from "@/lib/schemas";
import { cn } from "@/lib/cn";
import { QUIZ_COLOR_CLASSES, QuizShape, type QuizColor, type QuizShapeName } from "../QuizShape";
import type { ViewOption, ViewSlide } from "../SlideView";
import { SERIES } from "./palette";

const WordCloud = dynamic(() => import("./WordCloud").then((m) => m.WordCloud), { ssr: false });

const muted = "text-(--slide-muted)";
type ChoiceResults = Extract<SlideResults, { type: "multiple_choice" | "quiz_select" }>;
const spring = { type: "spring", stiffness: 140, damping: 22 } as const;

export function ResultsView({ slide, results }: { slide: ViewSlide; results: SlideResults }) {
  switch (results.type) {
    case "multiple_choice": {
      const chart = (slide.settings.chart_type as string) ?? "bars";
      if (chart === "donut" || chart === "pie") return <Donut results={results} pie={chart === "pie"} />;
      if (chart === "dots") return <Dots results={results} />;
      return (
        <Bars
          rows={results.options.map((o) => ({
            id: o.option_id,
            label: o.label,
            value: o.count,
            display: `${Math.round(o.percent)}%`,
            max: results.total_responses,
          }))}
        />
      );
    }
    case "quiz_select":
      return <QuizBars results={results} options={slide.options} />;
    case "hundred_points": {
      const max = Math.max(1, ...results.options.map((o) => o.average_points));
      return (
        <Bars
          rows={results.options.map((o) => ({
            id: o.option_id,
            label: o.label,
            value: o.average_points,
            display: `${o.average_points} pts`,
            max,
          }))}
          sortDesc
        />
      );
    }
    case "ranking":
      return (
        <LayoutGroup>
          <ol className="mt-[2cqw] flex flex-1 flex-col justify-center gap-[1cqw]">
            {results.options.map((o, i) => (
              <motion.li
                layout
                transition={spring}
                key={o.option_id}
                className="flex items-center gap-[2cqw] rounded-[1cqw] bg-(--slide-surface) px-[2cqw] py-[1.1cqw] text-[2.1cqw]"
              >
                <span className="w-[3cqw] font-heading text-[2.8cqw] font-bold text-(--slide-accent)">{i + 1}</span>
                <span className="flex-1">{o.label}</span>
                {o.average_position !== null && (
                  <span className={cn("text-[1.6cqw] tabular-nums", muted)}>
                    avg. place {o.average_position.toFixed(1)}
                  </span>
                )}
              </motion.li>
            ))}
          </ol>
        </LayoutGroup>
      );
    case "scales":
      return <Scales results={results} />;
    case "word_cloud":
      return results.words.length ? <WordCloud words={results.words} /> : <Empty />;
    case "open_ended":
      return <OpenEnded results={results} display={(slide.settings.display as string) ?? "cards"} />;
    case "qna":
      return <Qna results={results} />;
    case "grid_2x2":
      return <Grid results={results} slide={slide} />;
    case "guess_number":
      return <Guess results={results} />;
    case "quick_form":
      return (
        <div className="mt-[2cqw] flex flex-1 flex-col items-center justify-center text-center">
          <p className="font-heading text-[12cqw] leading-none font-extrabold text-(--slide-accent)">
            {results.total_responses}
          </p>
          <p className={cn("mt-[1cqw] text-[2.4cqw]", muted)}>
            {results.total_responses === 1 ? "person has" : "people have"} filled in the form
          </p>
        </div>
      );
    case "quiz_type_answer":
      return results.top_answers ? (
        <Bars
          rows={results.top_answers.map((a, i) => ({
            id: String(i),
            label: `${a.is_correct ? "✓ " : ""}${a.text}`,
            value: a.count,
            display: String(a.count),
            max: results.total_responses,
            highlight: a.is_correct,
          }))}
        />
      ) : (
        <Empty text={`${results.total_responses} answers in`} />
      );
    case "leaderboard":
      return <LeaderboardList entries={results.leaderboard.entries} />;
  }
}

function Empty({ text = "Waiting for answers…" }: { text?: string }) {
  return <p className={cn("m-auto text-[2.4cqw]", muted)}>{text}</p>;
}

type Row = { id: string; label: string; value: number; display: string; max: number; highlight?: boolean };
function Bars({ rows, sortDesc }: { rows: Row[]; sortDesc?: boolean }) {
  const shown = sortDesc ? [...rows].sort((a, b) => b.value - a.value) : rows;
  // Many options must still fit inside the 16:9 slide, so the rows get tighter as the list grows.
  const dense = shown.length > 5;
  const veryDense = shown.length > 8;
  return (
    <LayoutGroup>
      <ul
        className={cn(
          "mt-[2cqw] flex min-h-0 flex-1 flex-col justify-end",
          veryDense ? "gap-[0.4cqw]" : dense ? "gap-[0.6cqw]" : "gap-[1.1cqw]",
        )}
      >
        {shown.map((r) => (
          <motion.li layout transition={spring} key={r.id}>
            <div
              className={cn(
                "flex items-baseline justify-between gap-[2cqw]",
                veryDense ? "text-[1.35cqw]" : dense ? "text-[1.6cqw]" : "text-[2cqw]",
              )}
            >
              <span className="truncate">{r.label}</span>
              <span className="shrink-0 font-heading font-bold tabular-nums">{r.display}</span>
            </div>
            <div
              className={cn(
                "overflow-hidden rounded-full bg-(--slide-track)",
                veryDense ? "mt-[0.2cqw] h-[0.8cqw]" : dense ? "mt-[0.3cqw] h-[1.1cqw]" : "mt-[0.4cqw] h-[1.8cqw]",
              )}
            >
              <motion.div
                className={cn("h-full rounded-full", r.highlight === false ? "bg-(--slide-muted)" : "bg-(--slide-bar)")}
                initial={false}
                animate={{ width: `${r.max ? Math.min(100, (r.value / r.max) * 100) : 0}%` }}
                transition={spring}
              />
            </div>
          </motion.li>
        ))}
      </ul>
    </LayoutGroup>
  );
}

function QuizBars({ results, options }: { results: ChoiceResults; options: ViewOption[] }) {
  const max = Math.max(1, ...results.options.map((o) => o.count));
  return (
    <div className="mt-[2cqw] flex flex-1 items-end justify-center gap-[3cqw] pb-[1cqw]">
      {results.options.map((o, i) => {
        const opt = options.find((x) => x.id === o.option_id) ?? options[i];
        const color = (opt?.meta?.color as QuizColor) ?? "blue";
        const shape = (opt?.meta?.shape as QuizShapeName) ?? "circle";
        const dim = o.is_correct === false;
        return (
          <div
            key={o.option_id}
            className={cn("flex h-full w-[13cqw] flex-col items-center justify-end gap-[0.8cqw]", dim && "opacity-35")}
          >
            <span className="font-heading text-[2.6cqw] font-bold tabular-nums">{o.count}</span>
            <motion.div
              className={cn("w-full rounded-t-[0.8cqw]", QUIZ_COLOR_CLASSES[color])}
              initial={false}
              animate={{ height: `${(o.count / max) * 70 + 2}%` }}
              transition={spring}
            />
            <span className={cn("flex items-center gap-[0.6cqw] text-[1.6cqw]", o.is_correct && "font-bold")}>
              <QuizShape shape={shape} className="size-[2cqw]" />
              {o.is_correct && "✓"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Donut({ results, pie }: { results: ChoiceResults; pie: boolean }) {
  const total = results.options.reduce((t, o) => t + o.count, 0);
  const r = pie ? 25 : 38;
  const width = pie ? 50 : 16;
  const C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="mt-[2cqw] flex min-h-0 flex-1 items-center gap-[4cqw]">
      <svg
        viewBox="0 0 100 100"
        className="h-full max-h-[26cqw] shrink-0 -rotate-90"
        role="img"
        aria-label="Answer split"
      >
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth={width} className="stroke-(--slide-track)" />
        {total > 0 &&
          results.options.map((o, i) => {
            const len = (o.count / total) * C;
            const el = (
              <motion.circle
                key={o.option_id}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                strokeWidth={width}
                stroke={SERIES[i % SERIES.length]}
                initial={false}
                animate={{ strokeDasharray: `${len} ${C - len}`, strokeDashoffset: -offset }}
                transition={spring}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <ul className="space-y-[0.9cqw] text-[2cqw]">
        {results.options.map((o, i) => (
          <li key={o.option_id} className="flex items-center gap-[1.2cqw]">
            <span className="size-[1.6cqw] shrink-0 rounded-full" style={{ background: SERIES[i % SERIES.length] }} />
            <span className="flex-1">{o.label}</span>
            <span className="font-heading font-bold tabular-nums">{Math.round(o.percent)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Dots({ results }: { results: ChoiceResults }) {
  return (
    <div className="mt-[2cqw] grid flex-1 content-center gap-[1.4cqw]">
      {results.options.map((o, i) => (
        <div
          key={o.option_id}
          className="grid grid-cols-[minmax(0,30%)_1fr_auto] items-center gap-[2cqw] text-[1.9cqw]"
        >
          <span className="truncate">{o.label}</span>
          <div className="flex flex-wrap gap-[0.4cqw]">
            <AnimatePresence>
              {Array.from({ length: Math.min(o.count, 60) }, (_, j) => (
                <motion.span
                  key={j}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="size-[1.4cqw] rounded-full"
                  style={{ background: SERIES[i % SERIES.length] }}
                />
              ))}
            </AnimatePresence>
          </div>
          <span className="font-heading font-bold tabular-nums">{o.count}</span>
        </div>
      ))}
    </div>
  );
}

function Scales({ results }: { results: Extract<SlideResults, { type: "scales" }> }) {
  const span = results.max - results.min || 1;
  return (
    <div className="mt-[2cqw] flex min-h-0 flex-1 flex-col justify-center gap-[1.5cqw]">
      {results.statements.slice(0, 8).map((s) => {
        const most = Math.max(1, ...s.distribution);
        return (
          <div key={s.option_id} className="grid grid-cols-[minmax(0,34%)_1fr_6cqw] items-center gap-[2cqw]">
            <span className="truncate text-[1.8cqw]">{s.label}</span>
            <div className="relative h-[3cqw]">
              <div className="absolute inset-x-0 bottom-0 flex h-full items-end gap-[0.3cqw] opacity-35">
                {s.distribution.map((c, i) => (
                  <motion.div
                    key={i}
                    className="flex-1 rounded-t-[0.3cqw] bg-(--slide-bar)"
                    initial={false}
                    animate={{ height: `${(c / most) * 100}%` }}
                    transition={spring}
                  />
                ))}
              </div>
              <div className="absolute inset-x-0 top-1/2 h-[0.3cqw] -translate-y-1/2 rounded bg-(--slide-track)" />
              {s.average !== null && (
                <motion.div
                  className="absolute top-1/2 size-[2.2cqw] -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.4cqw] border-(--slide-bg) bg-(--slide-accent)"
                  initial={false}
                  animate={{ left: `${((s.average - results.min) / span) * 100}%` }}
                  transition={spring}
                />
              )}
            </div>
            <span className="text-right font-heading text-[2.2cqw] font-bold tabular-nums">
              {s.average === null ? "–" : s.average.toFixed(1)}
            </span>
          </div>
        );
      })}
      <div className={cn("mr-[8cqw] ml-[36%] flex justify-between text-[1.4cqw]", muted)}>
        <span>{results.min}</span>
        <span>{results.max}</span>
      </div>
    </div>
  );
}

function OpenEnded({ results, display }: { results: Extract<SlideResults, { type: "open_ended" }>; display: string }) {
  const entries = results.entries.filter(
    (e) => e.moderation_status !== "rejected" && e.moderation_status !== "pending",
  );
  const [i, setI] = useState(0);
  useEffect(() => {
    if (display !== "one_at_a_time" || entries.length < 2) return;
    const t = setInterval(() => setI((x) => x + 1), 6000);
    return () => clearInterval(t);
  }, [display, entries.length]);
  if (!entries.length) return <Empty />;
  if (display === "one_at_a_time") {
    const e = entries[i % entries.length]!;
    return (
      <div className="flex flex-1 items-center justify-center px-[4cqw]">
        <AnimatePresence mode="wait">
          <motion.blockquote
            key={e.response_id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="text-center"
          >
            <p className="font-heading text-[3.6cqw] leading-snug font-semibold">“{e.text}”</p>
            {e.author_name && <p className={cn("mt-[1.5cqw] text-[2cqw]", muted)}>– {e.author_name}</p>}
            <p className={cn("mt-[2cqw] text-[1.4cqw]", muted)}>
              {(i % entries.length) + 1} of {entries.length}
            </p>
          </motion.blockquote>
        </AnimatePresence>
      </div>
    );
  }
  const SHOWN = 12;
  return (
    <div className="relative mt-[2cqw] flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          "min-h-0 flex-1 overflow-hidden",
          display === "grid" ? "columns-3 gap-[1.2cqw]" : "grid grid-cols-3 content-start gap-[1.2cqw]",
        )}
      >
        <AnimatePresence initial={false}>
          {entries.slice(0, SHOWN).map((e) => (
            <motion.div
              key={e.response_id}
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mb-[1.2cqw] break-inside-avoid rounded-[1cqw] bg-(--slide-surface) p-[1.4cqw] text-[1.7cqw] leading-snug"
            >
              {e.text}
              {e.author_name && <span className={cn("mt-[0.6cqw] block text-[1.3cqw]", muted)}>– {e.author_name}</span>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {/* fade the last row instead of cutting it off, and say how many more there are */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-[2.6cqw] h-[6cqw] bg-linear-to-t from-(--slide-bg) to-transparent"
      />
      <p className={cn("h-[2.6cqw] text-[1.5cqw]", muted)}>
        {entries.length > SHOWN ? `Newest ${SHOWN} of ${entries.length} answers` : ""}
      </p>
    </div>
  );
}

function Qna({ results }: { results: Extract<SlideResults, { type: "qna" }> }) {
  const shown = results.questions.filter((q) => q.status === "visible" || q.status === "answered");
  if (!shown.length) return <Empty text="Questions appear here" />;
  return (
    <LayoutGroup>
      <ol className="mt-[2cqw] flex min-h-0 flex-1 flex-col gap-[1cqw] overflow-hidden">
        {shown.slice(0, 6).map((q) => (
          <motion.li
            layout
            transition={spring}
            key={q.id}
            className={cn(
              "flex items-center gap-[2cqw] rounded-[1cqw] bg-(--slide-surface) px-[2cqw] py-[1.2cqw]",
              q.status === "answered" && "opacity-50",
            )}
          >
            <span className="flex w-[5cqw] shrink-0 flex-col items-center font-heading text-[2.4cqw] font-bold text-(--slide-accent)">
              ▲<span className="tabular-nums">{q.upvote_count}</span>
            </span>
            <span className="flex-1 text-[2cqw] leading-snug">
              {q.text}
              {q.author_name && <span className={cn("block text-[1.4cqw]", muted)}>{q.author_name}</span>}
            </span>
            {q.status === "answered" && <span className={cn("text-[1.4cqw]", muted)}>Answered</span>}
          </motion.li>
        ))}
      </ol>
    </LayoutGroup>
  );
}

function Grid({ results, slide }: { results: Extract<SlideResults, { type: "grid_2x2" }>; slide: ViewSlide }) {
  const span = results.max - results.min || 1;
  const s = slide.settings as Record<string, string>;
  return (
    <div className="mt-[1.5cqw] flex min-h-0 flex-1 gap-[3cqw]">
      <div className="relative aspect-square h-full">
        <div className="absolute inset-[2.5cqw] grid grid-cols-2 grid-rows-2 gap-[0.3cqw]">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded-[0.4cqw] bg-(--slide-surface)" />
          ))}
          {results.items.map((it, i) =>
            it.average_x === null || it.average_y === null ? null : (
              <motion.span
                key={it.option_id}
                className="absolute grid size-[3cqw] -translate-x-1/2 translate-y-1/2 place-items-center rounded-full text-[1.4cqw] font-bold text-white"
                style={{ background: SERIES[i % SERIES.length] }}
                initial={false}
                animate={{
                  left: `${((it.average_x - results.min) / span) * 100}%`,
                  bottom: `${((it.average_y - results.min) / span) * 100}%`,
                }}
                transition={spring}
              >
                {i + 1}
              </motion.span>
            ),
          )}
        </div>
        <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 text-[1.3cqw]", muted)}>{s.x_label} →</span>
        <span className={cn("absolute top-1/2 left-0 -translate-y-1/2 -rotate-90 text-[1.3cqw]", muted)}>
          {s.y_label} →
        </span>
      </div>
      <ul className="space-y-[0.8cqw] self-center text-[1.8cqw]">
        {results.items.map((it, i) => (
          <li key={it.option_id} className="flex items-center gap-[1cqw]">
            <span
              className="grid size-[2.4cqw] place-items-center rounded-full text-[1.3cqw] font-bold text-white"
              style={{ background: SERIES[i % SERIES.length] }}
            >
              {i + 1}
            </span>
            {it.label}
            <span className={cn("text-[1.4cqw]", muted)}>({it.count})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Guess({ results }: { results: Extract<SlideResults, { type: "guess_number" }> }) {
  const span = results.max - results.min || 1;
  const most = Math.max(1, ...results.values.map((v) => v.count));
  const pos = (v: number) => `${((v - results.min) / span) * 100}%`;
  return (
    <div className="mt-auto pb-[2cqw]">
      <div className="relative h-[16cqw]">
        {results.values.map((v) => (
          <motion.div
            key={v.value}
            className="absolute bottom-0 w-[1.2cqw] -translate-x-1/2 rounded-t bg-(--slide-bar)"
            style={{ left: pos(v.value) }}
            initial={false}
            animate={{ height: `${(v.count / most) * 100}%` }}
            transition={spring}
          />
        ))}
        {results.correct_value !== null && (
          <div
            className="absolute top-0 bottom-0 w-[0.4cqw] -translate-x-1/2 bg-(--slide-accent)"
            style={{ left: pos(results.correct_value) }}
          >
            <span className="absolute -top-[3cqw] left-1/2 -translate-x-1/2 font-heading text-[2cqw] font-bold whitespace-nowrap text-(--slide-accent)">
              {results.correct_value}
            </span>
          </div>
        )}
      </div>
      <div className="h-[0.4cqw] rounded-full bg-(--slide-track)" />
      <div className={cn("mt-[0.8cqw] flex justify-between text-[1.6cqw] tabular-nums", muted)}>
        <span>{results.min}</span>
        <span>{results.average !== null && `Average ${results.average} · Median ${results.median}`}</span>
        <span>{results.max}</span>
      </div>
    </div>
  );
}

export function LeaderboardList({ entries }: { entries: { rank: number; display_name: string; points: number }[] }) {
  if (!entries.length) return <Empty text="No points yet" />;
  return (
    <LayoutGroup>
      <ol className="mt-[2cqw] flex flex-col gap-[0.8cqw]">
        {entries.map((e, i) => (
          <motion.li
            layout
            transition={spring}
            key={`${e.display_name}-${i}`}
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0, transition: { delay: i * 0.08 } }}
            className={cn(
              "flex items-center gap-[2cqw] rounded-[0.8cqw] px-[2cqw] py-[0.9cqw] text-[2.1cqw]",
              e.rank === 1 ? "bg-(--slide-accent) text-(--slide-bg)" : "bg-(--slide-surface)",
            )}
          >
            <span className="w-[3cqw] font-heading font-bold">{e.rank}</span>
            <span className="flex-1 font-medium">{e.display_name}</span>
            <span className="font-heading font-bold tabular-nums">{e.points}</span>
          </motion.li>
        ))}
      </ol>
    </LayoutGroup>
  );
}
