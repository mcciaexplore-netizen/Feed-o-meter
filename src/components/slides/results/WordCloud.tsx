"use client";

import CloudLayout from "d3-cloud";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { SERIES } from "./palette";

interface Placed {
  text: string;
  size: number;
  x: number;
  y: number;
}

const W = 1000;
const H = 480;

/** The heading font as loaded by next/font, for measuring words on a canvas. */
function headingFont(): string {
  if (typeof document === "undefined") return "sans-serif";
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-bricolage").trim();
  return v ? `${v}, sans-serif` : "sans-serif";
}

/**
 * Word cloud laid out with d3-cloud 2 in a fixed 1000x480 box (centred on 0,0); the SVG scales to the slide.
 * Bigger words were said by more people. Projector and presenter view only (not loaded on phones).
 */
export function WordCloud({ words }: { words: { text: string; count: number }[] }) {
  const key = useMemo(() => words.map((w) => `${w.text}:${w.count}`).join("|"), [words]);
  const [placed, setPlaced] = useState<Placed[]>([]);

  useEffect(() => {
    let cancelled = false;
    // let the page paint first; layout can take a few milliseconds for many words
    const id = requestAnimationFrame(() => {
      const shown = words.slice(0, 80);
      const max = Math.max(...shown.map((w) => w.count));
      const min = Math.min(...shown.map((w) => w.count));
      const size = (c: number) => Math.round(max === min ? 64 : 24 + ((c - min) / (max - min)) * 76);
      const font = headingFont();
      const layout = new CloudLayout()
        .size([W, H])
        .overflow(false)
        .random(() => 0.5);
      const out: Placed[] = [];
      for (const w of [...shown].sort((a, b) => b.count - a.count)) {
        try {
          const sprite = layout.getSprite(w.text, { font, weight: 700, size: size(w.count), rotate: 0, padding: 6 });
          if (!sprite) continue;
          const r = layout.place(sprite);
          if (r) out.push({ text: w.text, size: size(w.count), x: r.x, y: r.y });
        } catch {
          /* a word that cannot be measured is skipped, not fatal */
        }
      }
      if (!cancelled) setPlaced(out);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <svg
      viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`}
      className="mt-[1cqw] h-full min-h-0 w-full flex-1"
      role="img"
      aria-label={`Word cloud: ${words
        .slice(0, 10)
        .map((w) => `${w.text} (${w.count})`)
        .join(", ")}`}
    >
      {placed.map((w, i) => (
        <motion.text
          key={w.text}
          textAnchor="middle"
          fontFamily="var(--font-bricolage), sans-serif"
          fontWeight={700}
          fill={i === 0 ? "var(--slide-accent)" : SERIES[(i % (SERIES.length - 1)) + 1]}
          initial={{ opacity: 0, x: w.x, y: w.y, fontSize: w.size }}
          animate={{ opacity: 1, x: w.x, y: w.y, fontSize: w.size }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        >
          {w.text}
        </motion.text>
      ))}
    </svg>
  );
}
