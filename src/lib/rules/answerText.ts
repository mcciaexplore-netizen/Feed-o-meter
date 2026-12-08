/**
 * An answer as one readable line of text. Used for the report tables and Excel files, and for the `answer` text
 * sent to the Development Team save API. One function, so a report always matches what was sent.
 * Relative imports only: the mock backend and the browser both use it.
 */
export interface TextOption {
  id: string;
  label: string;
}

export function answerText(type: string, options: readonly TextOption[], answer: Record<string, unknown>): string {
  const label = (id: string) => options.find((o) => o.id === id)?.label ?? "(removed option)";
  switch (type) {
    case "multiple_choice":
    case "quiz_select":
      return ((answer.option_ids as string[]) ?? []).map(label).join("; ");
    case "word_cloud":
      return ((answer.words as string[]) ?? []).join(", ");
    case "open_ended":
    case "quiz_type_answer":
      return String(answer.text ?? "");
    case "scales":
      return Object.entries((answer.ratings as Record<string, number>) ?? {})
        .map(([id, v]) => `${label(id)}: ${v}`)
        .join("; ");
    case "ranking":
      return ((answer.order as string[]) ?? []).map((id, i) => `${i + 1}. ${label(id)}`).join("; ");
    case "hundred_points":
      return Object.entries((answer.points as Record<string, number>) ?? {})
        .filter(([, v]) => v > 0)
        .map(([id, v]) => `${label(id)}: ${v}`)
        .join("; ");
    case "grid_2x2":
      return Object.entries((answer.positions as Record<string, { x: number; y: number }>) ?? {})
        .map(([id, p]) => `${label(id)} (${p.x}, ${p.y})`)
        .join("; ");
    case "guess_number":
      return String(answer.value ?? "");
    case "quick_form":
      return Object.entries((answer.fields as Record<string, string | number | boolean>) ?? {})
        .map(([id, v]) => `${label(id)}: ${typeof v === "boolean" ? (v ? "Yes" : "No") : v}`)
        .join("; ");
    default:
      return "";
  }
}
