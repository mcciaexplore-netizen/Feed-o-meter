"use client";

/** Combined results on the phone (no names). Plain HTML bars, no chart libraries. */
import type { SlideResults } from "@/lib/schemas";

function Bar({ label, pct, right }: { label: string; pct: number; right: string }) {
  return (
    <li>
      <div className="flex justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{right}</span>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-ink-100">
        <div
          className="h-full rounded-full bg-green-600 transition-[width] duration-500"
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
    </li>
  );
}

export function PhoneResults({ results }: { results: SlideResults }) {
  switch (results.type) {
    case "multiple_choice":
      return (
        <ul className="space-y-3">
          {results.options.map((o) => (
            <Bar key={o.option_id} label={o.label} pct={o.percent} right={`${Math.round(o.percent)}%`} />
          ))}
        </ul>
      );
    case "hundred_points": {
      const max = Math.max(1, ...results.options.map((o) => o.average_points));
      return (
        <ul className="space-y-3">
          {results.options.map((o) => (
            <Bar key={o.option_id} label={o.label} pct={(o.average_points / max) * 100} right={`${o.average_points}`} />
          ))}
        </ul>
      );
    }
    case "scales":
      return (
        <ul className="space-y-3">
          {results.statements.map((s) => (
            <Bar
              key={s.option_id}
              label={s.label}
              pct={s.average === null ? 0 : ((s.average - results.min) / (results.max - results.min || 1)) * 100}
              right={s.average === null ? "–" : s.average.toFixed(1)}
            />
          ))}
        </ul>
      );
    case "ranking":
      return (
        <ol className="space-y-1.5">
          {results.options.map((o, i) => (
            <li key={o.option_id} className="flex gap-2">
              <span className="w-5 font-bold text-green-700">{i + 1}</span>
              {o.label}
            </li>
          ))}
        </ol>
      );
    case "word_cloud": {
      const max = Math.max(1, ...results.words.map((w) => w.count));
      return (
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {results.words.slice(0, 30).map((w) => (
            <span
              key={w.text}
              className="font-heading font-bold text-navy-800"
              style={{ fontSize: `${0.9 + (w.count / max) * 1.2}rem` }}
            >
              {w.text}
            </span>
          ))}
        </p>
      );
    }
    case "open_ended":
      return (
        <ul className="space-y-2">
          {results.entries.slice(0, 20).map((e) => (
            <li key={e.response_id} className="rounded-lg bg-white p-3 text-sm ring-1 ring-ink-200">
              {e.text}
              {e.author_name && <span className="mt-1 block text-xs text-ink-500">– {e.author_name}</span>}
            </li>
          ))}
        </ul>
      );
    case "grid_2x2":
      return (
        <ul className="space-y-1 text-sm">
          {results.items.map((i) => (
            <li key={i.option_id} className="flex justify-between">
              <span>{i.label}</span>
              <span className="text-ink-600 tabular-nums">
                {i.average_x === null ? "–" : `${i.average_x}, ${i.average_y}`}
              </span>
            </li>
          ))}
        </ul>
      );
    case "guess_number":
      return (
        <p className="text-sm">
          Average <strong>{results.average ?? "–"}</strong> · Median <strong>{results.median ?? "–"}</strong>
          {results.correct_value !== null && (
            <>
              {" "}
              · Correct <strong className="text-green-800">{results.correct_value}</strong>
            </>
          )}
        </p>
      );
    default:
      return null;
  }
}
