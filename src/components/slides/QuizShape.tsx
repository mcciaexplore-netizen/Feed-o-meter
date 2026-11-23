import { QUIZ_COLORS, QUIZ_SHAPES } from "@/lib/schemas/slides";
import { cn } from "@/lib/cn";

export type QuizColor = (typeof QUIZ_COLORS)[number];
export type QuizShapeName = (typeof QUIZ_SHAPES)[number];

/** Background + text classes per quiz colour. Text is white except on amber (navy for contrast). */
export const QUIZ_COLOR_CLASSES: Record<QuizColor, string> = {
  red: "bg-quiz-red text-white",
  blue: "bg-quiz-blue text-white",
  amber: "bg-quiz-amber text-navy-900",
  green: "bg-quiz-green text-white",
  purple: "bg-quiz-purple text-white",
  teal: "bg-quiz-teal text-white",
};

export const QUIZ_SHAPE_LABEL: Record<QuizShapeName, string> = {
  triangle: "Triangle",
  diamond: "Diamond",
  circle: "Circle",
  square: "Square",
  star: "Star",
  hexagon: "Hexagon",
};

/** Shape icon so colour-blind players can tell answers apart. */
export function QuizShape({ shape, className }: { shape: QuizShapeName; className?: string }) {
  const common = { fill: "currentColor" };
  return (
    <svg viewBox="0 0 24 24" className={cn("size-6 shrink-0", className)} aria-hidden>
      {shape === "triangle" && <path d="M12 3 22 20H2Z" {...common} />}
      {shape === "diamond" && <path d="M12 2 22 12 12 22 2 12Z" {...common} />}
      {shape === "circle" && <circle cx="12" cy="12" r="9.5" {...common} />}
      {shape === "square" && <rect x="3" y="3" width="18" height="18" rx="1.5" {...common} />}
      {shape === "star" && (
        <path d="m12 2 2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6Z" {...common} />
      )}
      {shape === "hexagon" && <path d="M7 3h10l5 9-5 9H7l-5-9Z" {...common} />}
    </svg>
  );
}
