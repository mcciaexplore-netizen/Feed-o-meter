import type { ParticipantSlide } from "@/lib/schemas";
import { t } from "@/lib/i18n";
import { Question } from "./Question";

/** Content slides on a phone in a self-paced session (there is no projector to look at, so the content shows here). */
export const CONTENT_TYPES = new Set(["heading", "paragraph", "bullets", "image", "video", "big_number", "quote"]);

export function ContentSlide({ slide }: { slide: ParticipantSlide }) {
  const s = slide.settings as Record<string, unknown>;
  return (
    <Question slide={slide}>
      {slide.type === "bullets" && (
        <ul className="list-disc space-y-2 pl-5 text-lg text-ink-800">
          {((s.items as string[] | undefined) ?? []).map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
      {slide.type === "big_number" && (
        <div className="rounded-2xl bg-white p-6 text-center shadow-(--shadow-card)">
          <p className="font-heading text-6xl font-extrabold text-brand-600">{String(s.number ?? "")}</p>
          {!!s.label && <p className="mt-2 text-lg text-ink-700">{String(s.label)}</p>}
        </div>
      )}
      {slide.type === "quote" && !!s.author && <p className="text-ink-600">— {String(s.author)}</p>}
      {slide.type === "image" && !!s.caption && <p className="text-ink-600">{String(s.caption)}</p>}
      {slide.type === "video" && !!s.video_url && (
        <a
          href={String(s.video_url)}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex h-12 items-center rounded-xl bg-navy-900 px-5 font-semibold text-white"
        >
          ▶ {t("self.watchVideo")}
        </a>
      )}
    </Question>
  );
}
