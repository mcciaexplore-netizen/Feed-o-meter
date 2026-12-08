/**
 * Presenter display of a slide (projector, editor preview, thumbnails). Sizes use cqw (container width) so the
 * same slide reads well at any size. Phase 2 shows the empty "waiting for answers" state; Phase 3 adds live results.
 * Never shows participant names.
 */
"use client";

import { QRCodeSVG } from "qrcode.react";
import type { ReactNode } from "react";
import { getSettings, type SlideLayout, type SlideResults, type SlideType, type ThemeName } from "@/lib/schemas";
import { FormFieldMeta } from "@/lib/schemas/slides";
import { cn } from "@/lib/cn";
import { useCountdown } from "@/lib/realtime/useCountdown";
import { QUIZ_COLOR_CLASSES, QuizShape, type QuizColor, type QuizShapeName } from "./QuizShape";
import { ResultsView } from "./results/ResultsView";
import { SlideFrame } from "./SlideFrame";

export interface ViewOption {
  id?: string;
  label: string;
  image_url?: string | null;
  is_correct?: boolean;
  kind?: string;
  meta?: Record<string, unknown>;
}
export interface ViewSlide {
  type: SlideType;
  title: string;
  description: string | null;
  image_url: string | null;
  layout: SlideLayout;
  settings: Record<string, unknown>;
  time_limit_sec: number | null;
  options: ViewOption[];
}

export interface SlideViewProps {
  slide: ViewSlide;
  /** Live results (projector / presenter). Omit for the editor preview. */
  results?: SlideResults | null;
  /** Results exist but the presenter has hidden them: show a neutral "hidden" state. */
  resultsHidden?: boolean;
  theme: ThemeName;
  joinCode?: string;
  joinUrl?: string;
  /** Show quiz correct answers (editor only, never the projector before the quiz ends). */
  showCorrect?: boolean;
  /** Quiz timer state (projector / presenter). While it is not "ended", a quiz slide shows the question and the countdown. */
  quiz?: QuizClock | null;
  className?: string;
  label?: string;
}

export interface QuizClock {
  status: "not_started" | "running" | "ended";
  endsAt: string | null;
}

export function youtubeId(url: string): string | null {
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  return m ? m[1]! : null;
}

const muted = "text-(--slide-muted)";

export function SlideView({
  slide,
  theme,
  results,
  resultsHidden,
  joinCode = "123 456",
  joinUrl = "pulse.mccia.org.in/join",
  showCorrect,
  quiz,
  className,
  label,
}: SlideViewProps) {
  const hasImage = !!slide.image_url && slide.type !== "image";
  const layout = hasImage ? slide.layout : "default";
  // a quiz question shows the question and the countdown until the timer ends; results (with the right answer) come after
  const quizOpen =
    (slide.type === "quiz_select" || slide.type === "quiz_type_answer") && !!quiz && quiz.status !== "ended";
  const live = !!results && !CONTENT_ONLY.has(slide.type) && !quizOpen;
  const body = live ? (
    <LiveBody slide={slide} results={results} hidden={!!resultsHidden} quiz={quiz} />
  ) : (
    <Body
      slide={slide}
      joinCode={joinCode}
      joinUrl={joinUrl}
      showCorrect={showCorrect}
      quiz={quiz}
      onImage={layout === "image_background"}
    />
  );

  return (
    <SlideFrame theme={theme} className={className} label={label ?? slide.title}>
      {layout === "image_background" && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={slide.image_url!} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-navy-950/65" />
        </>
      )}
      <div
        className={cn(
          "relative flex h-full min-h-0 gap-[3cqw]",
          layout === "image_right" && "flex-row",
          layout === "image_left" && "flex-row-reverse",
          layout === "image_background" && "text-white",
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{body}</div>
        {(layout === "image_left" || layout === "image_right") && (
          <div className="w-[38%] shrink-0 overflow-hidden rounded-[1cqw]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={slide.image_url!} alt="" className="h-full w-full object-cover" />
          </div>
        )}
      </div>
    </SlideFrame>
  );
}

const CONTENT_ONLY = new Set<SlideType>([
  "heading",
  "paragraph",
  "bullets",
  "image",
  "video",
  "big_number",
  "quote",
  "join_instructions",
]);

function LiveBody({
  slide,
  results,
  hidden,
  quiz,
}: {
  slide: ViewSlide;
  results: SlideResults;
  hidden: boolean;
  quiz?: QuizClock | null;
}) {
  const isQuiz = slide.type === "quiz_select" || slide.type === "quiz_type_answer";
  return (
    <>
      <div className="flex items-start justify-between gap-[2cqw]">
        <Title>{slide.title || (slide.type === "leaderboard" ? "Leaderboard" : "")}</Title>
        {isQuiz && slide.time_limit_sec && <Timer seconds={slide.time_limit_sec} quiz={quiz} />}
      </div>
      {slide.description && slide.type !== "leaderboard" && <Desc>{slide.description}</Desc>}
      {hidden && slide.type !== "leaderboard" ? (
        <div className="m-auto flex flex-col items-center gap-[1cqw] text-center">
          <span className="font-heading text-[8cqw] leading-none font-extrabold text-(--slide-accent)">
            {results.total_responses}
          </span>
          <span className={cn("text-[2.2cqw]", muted)}>
            {results.type === "qna" ? "questions" : "answers"} so far · results hidden
          </span>
        </div>
      ) : (
        <ResultsView slide={slide} results={results} />
      )}
    </>
  );
}

function Title({ children, size = "md" }: { children: ReactNode; size?: "md" | "lg" | "xl" }) {
  return (
    <h2
      className={cn(
        "font-heading leading-[1.12] font-bold tracking-tight",
        size === "md" && "text-[3.6cqw]",
        size === "lg" && "text-[5.2cqw]",
        size === "xl" && "text-[6.4cqw]",
      )}
    >
      {children || <span className="opacity-40">Untitled</span>}
    </h2>
  );
}
function Desc({ children }: { children: ReactNode }) {
  return children ? (
    <p className={cn("mt-[1cqw] text-[2cqw] leading-snug whitespace-pre-line", muted)}>{children}</p>
  ) : null;
}
function Waiting({ text = "Answers appear here as they come in" }: { text?: string }) {
  return <p className={cn("mt-auto pt-[1.5cqw] text-[1.5cqw]", muted)}>{text}</p>;
}

function Body({
  slide,
  joinCode,
  joinUrl,
  showCorrect,
  quiz,
  onImage,
}: {
  slide: ViewSlide;
  joinCode: string;
  joinUrl: string;
  showCorrect?: boolean;
  quiz?: QuizClock | null;
  onImage: boolean;
}) {
  const opts = slide.options;
  const t = slide.type;

  switch (t) {
    case "multiple_choice":
    case "hundred_points":
    case "ranking": {
      const s = t === "multiple_choice" ? getSettings("multiple_choice", slide.settings) : null;
      const chart = s?.chart_type ?? "bars";
      return (
        <>
          <Title>{slide.title}</Title>
          <Desc>{slide.description}</Desc>
          {t === "multiple_choice" && chart !== "bars" ? (
            <div className="mt-[2cqw] flex min-h-0 flex-1 items-center gap-[4cqw]">
              <svg viewBox="0 0 100 100" className="h-full max-h-[22cqw] shrink-0" aria-hidden>
                {chart === "dots" ? (
                  Array.from({ length: 25 }, (_, i) => (
                    <circle
                      key={i}
                      cx={12 + (i % 5) * 19}
                      cy={12 + Math.floor(i / 5) * 19}
                      r="6"
                      className="fill-(--slide-track)"
                    />
                  ))
                ) : (
                  <circle
                    cx="50"
                    cy="50"
                    r={chart === "pie" ? 25 : 40}
                    fill="none"
                    strokeWidth={chart === "pie" ? 50 : 16}
                    className="stroke-(--slide-track)"
                  />
                )}
              </svg>
              <ul className="space-y-[0.8cqw] text-[1.9cqw]">
                {opts.map((o, i) => (
                  <li key={o.id ?? i} className="flex items-center gap-[1cqw]">
                    <span
                      className="size-[1.4cqw] rounded-full bg-(--slide-bar)"
                      style={{ opacity: 1 - i * (0.7 / Math.max(opts.length, 1)) }}
                    />
                    {o.label || `Option ${i + 1}`}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className="mt-[2.2cqw] flex min-h-0 flex-1 flex-col justify-end gap-[1.1cqw]">
              {opts.map((o, i) => (
                <li key={o.id ?? i}>
                  <div className="flex items-baseline justify-between gap-[2cqw] text-[1.9cqw]">
                    <span className="flex min-w-0 items-center gap-[1cqw] truncate">
                      {t === "ranking" && <span className="font-heading font-bold text-(--slide-accent)">{i + 1}</span>}
                      {o.label || <span className="opacity-40">{`Option ${i + 1}`}</span>}
                    </span>
                    <span className={cn("shrink-0 tabular-nums", muted)}>
                      {t === "hundred_points" ? "0 pts" : t === "ranking" ? "" : "0"}
                    </span>
                  </div>
                  <div className="mt-[0.4cqw] h-[1.6cqw] rounded-full bg-(--slide-track)" />
                </li>
              ))}
            </ul>
          )}
          <Waiting />
        </>
      );
    }
    case "word_cloud":
      return (
        <>
          <Title>{slide.title}</Title>
          <Desc>{slide.description}</Desc>
          <div
            className="flex flex-1 flex-wrap content-center items-center justify-center gap-x-[2.5cqw] gap-y-[1cqw] opacity-25"
            aria-hidden
          >
            {["Practical", "Useful", "Engaging", "Clear", "Insightful", "Interactive", "Inspiring"].map((w, i) => (
              <span
                key={w}
                className="font-heading font-bold"
                style={{ fontSize: `${[5.5, 3, 4, 2.4, 3.4, 2.2, 2.8][i]}cqw` }}
              >
                {w}
              </span>
            ))}
          </div>
          <Waiting text="Words appear here, bigger when more people say them" />
        </>
      );
    case "open_ended":
      return (
        <>
          <Title>{slide.title}</Title>
          <Desc>{slide.description}</Desc>
          <div className="mt-[2cqw] grid flex-1 grid-cols-3 gap-[1.5cqw]" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-[1cqw] bg-(--slide-surface) p-[1.5cqw]">
                <div className="h-[1.2cqw] w-4/5 rounded bg-(--slide-track)" />
                <div className="mt-[0.8cqw] h-[1.2cqw] w-3/5 rounded bg-(--slide-track)" />
              </div>
            ))}
          </div>
          <Waiting />
        </>
      );
    case "scales": {
      const s = getSettings("scales", slide.settings);
      return (
        <>
          <Title>{slide.title}</Title>
          <Desc>{slide.description}</Desc>
          <div className="mt-[2cqw] flex min-h-0 flex-1 flex-col justify-center gap-[1.6cqw]">
            {opts.slice(0, 8).map((o, i) => (
              <div key={o.id ?? i} className="grid grid-cols-[minmax(0,38%)_1fr] items-center gap-[2cqw]">
                <span className="truncate text-[1.8cqw]">
                  {o.label || <span className="opacity-40">Statement {i + 1}</span>}
                </span>
                <div className="relative h-[1.4cqw] rounded-full bg-(--slide-track)" />
              </div>
            ))}
            {opts.length > 8 && <p className={cn("text-[1.5cqw]", muted)}>+{opts.length - 8} more</p>}
          </div>
          <div className={cn("ml-[40%] flex justify-between pt-[1cqw] text-[1.5cqw]", muted)}>
            <span>
              {s.min} · {s.min_label}
            </span>
            <span>
              {s.max_label} · {s.max}
            </span>
          </div>
        </>
      );
    }
    case "qna":
      return (
        <>
          <Title>{slide.title}</Title>
          <Desc>{slide.description}</Desc>
          <div className="flex flex-1 flex-col items-center justify-center gap-[1cqw] text-center">
            <span className="grid size-[8cqw] place-items-center rounded-full bg-(--slide-surface) font-heading text-[4cqw] font-bold text-(--slide-accent)">
              ?
            </span>
            <p className={cn("text-[2cqw]", muted)}>
              Questions from the audience appear here. People can upvote the ones they want answered.
            </p>
          </div>
        </>
      );
    case "grid_2x2": {
      const s = getSettings("grid_2x2", slide.settings);
      return (
        <>
          <Title>{slide.title}</Title>
          <div className="mt-[1.5cqw] flex min-h-0 flex-1 gap-[3cqw]">
            <div className="relative aspect-square h-full max-h-full">
              <div className="absolute inset-[2cqw] grid grid-cols-2 grid-rows-2 gap-[0.4cqw]">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="rounded-[0.5cqw] bg-(--slide-surface)" />
                ))}
              </div>
              <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 text-[1.3cqw]", muted)}>
                {s.x_label} →
              </span>
              <span
                className={cn(
                  "absolute top-1/2 left-0 origin-left translate-x-[1.2cqw] -translate-y-1/2 -rotate-90 text-[1.3cqw]",
                  muted,
                )}
              >
                {s.y_label} →
              </span>
            </div>
            <ul className="space-y-[0.8cqw] self-center text-[1.8cqw]">
              {opts.map((o, i) => (
                <li key={o.id ?? i} className="flex items-center gap-[1cqw]">
                  <span className="grid size-[2.4cqw] place-items-center rounded-full bg-(--slide-bar) text-[1.3cqw] font-bold text-(--slide-bg)">
                    {i + 1}
                  </span>
                  {o.label}
                </li>
              ))}
            </ul>
          </div>
        </>
      );
    }
    case "guess_number": {
      const s = getSettings("guess_number", slide.settings);
      return (
        <>
          <Title>{slide.title}</Title>
          <Desc>{slide.description}</Desc>
          <div className="mt-auto pb-[3cqw]">
            <div className="h-[0.5cqw] rounded-full bg-(--slide-track)" />
            <div className={cn("mt-[1cqw] flex justify-between text-[1.8cqw] tabular-nums", muted)}>
              <span>{s.min}</span>
              <span>{s.max}</span>
            </div>
          </div>
          <Waiting text="Guesses appear here; the correct number shows when you reveal results" />
        </>
      );
    }
    case "quick_form":
      return (
        <>
          <Title>{slide.title}</Title>
          <Desc>{slide.description}</Desc>
          <ul className="mt-[2cqw] space-y-[1.4cqw]">
            {opts.map((o, i) => {
              const m = FormFieldMeta.safeParse(o.meta ?? {});
              return (
                <li key={o.id ?? i} className="text-[1.8cqw]">
                  {o.label || <span className="opacity-40">Field {i + 1}</span>}
                  {m.success && m.data.required && <span className="text-(--slide-accent)"> *</span>}
                  <div className="mt-[0.5cqw] h-[2.8cqw] rounded-[0.6cqw] bg-(--slide-surface)" />
                </li>
              );
            })}
          </ul>
          <Waiting text="Answers are private: only the number of replies shows on screen" />
        </>
      );
    case "quiz_select":
      return (
        <>
          <div className="flex items-start justify-between gap-[2cqw]">
            <Title>{slide.title}</Title>
            <Timer seconds={slide.time_limit_sec ?? 20} quiz={quiz} />
          </div>
          <div className={cn("mt-auto grid gap-[1.2cqw]", opts.length > 4 ? "grid-cols-3" : "grid-cols-2")}>
            {opts.map((o, i) => {
              const color = (o.meta?.color as QuizColor) ?? "blue";
              const shape = (o.meta?.shape as QuizShapeName) ?? "circle";
              return (
                <div
                  key={o.id ?? i}
                  className={cn(
                    "flex min-h-[7cqw] items-center gap-[1.4cqw] rounded-[1cqw] px-[1.8cqw] py-[1.2cqw] text-[2cqw] font-semibold",
                    QUIZ_COLOR_CLASSES[color],
                    showCorrect && !o.is_correct && "opacity-40",
                  )}
                >
                  <QuizShape shape={shape} className="size-[3cqw]" />
                  <span className="min-w-0 flex-1 leading-tight">
                    {o.label || <span className="opacity-60">Answer {i + 1}</span>}
                  </span>
                  {showCorrect && o.is_correct && <span className="text-[2.4cqw]">✓</span>}
                </div>
              );
            })}
          </div>
        </>
      );
    case "quiz_type_answer":
      return (
        <>
          <div className="flex items-start justify-between gap-[2cqw]">
            <Title>{slide.title}</Title>
            <Timer seconds={slide.time_limit_sec ?? 30} quiz={quiz} />
          </div>
          <div className="mt-auto rounded-[1cqw] bg-(--slide-surface) p-[2.5cqw] text-center text-[2.4cqw]">
            Type your answer on your phone
          </div>
          {showCorrect && opts.length > 0 && (
            <p className={cn("mt-[1.2cqw] text-[1.6cqw]", muted)}>Accepted: {opts.map((o) => o.label).join(", ")}</p>
          )}
        </>
      );
    case "leaderboard": {
      const s = getSettings("leaderboard", slide.settings);
      return (
        <>
          <Title>{slide.title || (s.is_final ? "Final leaderboard" : "Leaderboard")}</Title>
          <ol className="mt-[2cqw] space-y-[0.9cqw]">
            {Array.from({ length: Math.min(s.top_n, 5) }, (_, i) => (
              <li
                key={i}
                className="flex items-center gap-[2cqw] rounded-[0.8cqw] bg-(--slide-surface) px-[2cqw] py-[0.9cqw] text-[2cqw]"
              >
                <span className="w-[3cqw] font-heading font-bold text-(--slide-accent)">{i + 1}</span>
                <span className="h-[1.3cqw] w-1/3 rounded bg-(--slide-track)" />
                <span className={cn("ml-auto tabular-nums", muted)}>0</span>
              </li>
            ))}
          </ol>
          <Waiting text={`Top ${s.top_n} players (first name and last initial) appear here`} />
        </>
      );
    }
    case "heading":
      return (
        <div className="flex flex-1 flex-col justify-center">
          <Title size="xl">{slide.title}</Title>
          {slide.description && (
            <p className={cn("mt-[1.5cqw] text-[2.6cqw]", onImage ? "text-white/80" : muted)}>{slide.description}</p>
          )}
        </div>
      );
    case "paragraph":
      return (
        <>
          <Title>{slide.title}</Title>
          <p className="mt-[2cqw] text-[2.3cqw] leading-relaxed whitespace-pre-line">{slide.description}</p>
        </>
      );
    case "bullets": {
      const items = getSettings("bullets", slide.settings).items;
      return (
        <>
          <Title>{slide.title}</Title>
          <ul className="mt-[2.5cqw] space-y-[1.4cqw] text-[2.5cqw]">
            {items.map((b, i) => (
              <li key={i} className="flex gap-[1.5cqw]">
                <span className="mt-[1cqw] size-[1.1cqw] shrink-0 rounded-full bg-(--slide-accent)" />
                <span>{b || <span className="opacity-40">Point {i + 1}</span>}</span>
              </li>
            ))}
          </ul>
        </>
      );
    }
    case "image": {
      const caption = getSettings("image", slide.settings).caption;
      return (
        <>
          {slide.title && <Title>{slide.title}</Title>}
          <div className="mt-[1.5cqw] grid min-h-0 flex-1 place-items-center overflow-hidden rounded-[1cqw] bg-(--slide-surface)">
            {slide.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slide.image_url} alt={caption || slide.title} className="h-full w-full object-contain" />
            ) : (
              <span className={cn("text-[2cqw]", muted)}>Add an image</span>
            )}
          </div>
          {caption && <p className={cn("mt-[1cqw] text-center text-[1.7cqw]", muted)}>{caption}</p>}
        </>
      );
    }
    case "video": {
      const url = getSettings("video", slide.settings).video_url;
      const id = youtubeId(url);
      return (
        <>
          {slide.title && <Title>{slide.title}</Title>}
          <div className="relative mt-[1.5cqw] grid min-h-0 flex-1 place-items-center overflow-hidden rounded-[1cqw] bg-black">
            {id ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-80"
              />
            ) : null}
            <span className="relative grid size-[8cqw] place-items-center rounded-full bg-white/90 text-[3.5cqw] text-navy-900">
              ▶
            </span>
            {!id && (
              <span className="absolute bottom-[2cqw] text-[1.7cqw] text-white/70">
                {url ? "This is not a YouTube link" : "Add a YouTube link"}
              </span>
            )}
          </div>
        </>
      );
    }
    case "big_number": {
      const s = getSettings("big_number", slide.settings);
      return (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <span className="font-heading text-[14cqw] leading-none font-extrabold text-(--slide-accent)">
            {s.number || "0"}
          </span>
          {s.label && <p className="mt-[1.5cqw] text-[3cqw]">{s.label}</p>}
          {slide.title && <p className={cn("mt-[1cqw] text-[2cqw]", muted)}>{slide.title}</p>}
        </div>
      );
    }
    case "quote": {
      const author = getSettings("quote", slide.settings).author;
      return (
        <div className="flex flex-1 flex-col justify-center px-[3cqw]">
          <span aria-hidden className="font-heading text-[12cqw] leading-[0.6] text-(--slide-accent)">
            “
          </span>
          <blockquote className="font-heading text-[3.8cqw] leading-snug font-semibold">
            {slide.description || <span className="opacity-40">Quote</span>}
          </blockquote>
          {author && <p className={cn("mt-[2cqw] text-[2.2cqw]", muted)}>– {author}</p>}
        </div>
      );
    }
    case "join_instructions":
      return (
        <div className="flex flex-1 items-center gap-[5cqw]">
          <div className="flex-1">
            <p className={cn("text-[2.6cqw]", muted)}>{slide.title || "Join on your phone"}</p>
            <p className="mt-[1.5cqw] text-[2.4cqw]">
              Open your WhatsApp link, or go to <strong className="text-(--slide-accent)">{joinUrl}</strong> and enter
            </p>
            <p className="mt-[1cqw] font-heading text-[11cqw] leading-none font-extrabold tracking-wider">{joinCode}</p>
          </div>
          <div className="rounded-[1.5cqw] bg-white p-[1.5cqw]">
            <QRCodeSVG value={`https://${joinUrl.replace(/^https?:\/\//, "")}`} className="size-[22cqw]" />
          </div>
        </div>
      );
  }
}

/** Round countdown. In the editor it shows the time limit; on the projector it counts down on the server clock. */
function Timer({ seconds, quiz }: { seconds: number; quiz?: QuizClock | null }) {
  const left = useCountdown(quiz?.status === "running" ? quiz.endsAt : null);
  const shown = !quiz || quiz.status === "not_started" ? seconds : quiz.status === "ended" ? 0 : Math.ceil(left);
  const urgent = quiz?.status === "running" && left <= 5;
  return (
    <span
      role={quiz ? "timer" : undefined}
      aria-label={quiz ? `${shown} seconds left` : undefined}
      className={cn(
        "grid size-[7cqw] shrink-0 place-items-center rounded-full border-[0.5cqw] font-heading text-[2.6cqw] font-bold tabular-nums transition-colors",
        urgent ? "border-danger-600 text-danger-600" : "border-(--slide-accent)",
        quiz?.status === "ended" && "opacity-50",
      )}
    >
      {shown}
    </span>
  );
}
