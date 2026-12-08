import type { ReactNode } from "react";
import type { ParticipantSlide } from "@/lib/schemas";

/** Question header (title, description, image) with the answer area below. Used by every phone screen. */
export function Question({ slide, children }: { slide: ParticipantSlide; children: ReactNode }) {
  return (
    <article className="space-y-5">
      <header>
        <h1 className="font-heading text-2xl leading-snug font-bold text-navy-900">{slide.title}</h1>
        {slide.description && <p className="mt-1 whitespace-pre-line text-ink-600">{slide.description}</p>}
        {slide.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={slide.image_url} alt="" loading="lazy" className="mt-3 max-h-48 w-full rounded-xl object-cover" />
        )}
      </header>
      {children}
    </article>
  );
}
