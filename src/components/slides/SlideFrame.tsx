import type { ReactNode } from "react";
import type { ThemeName } from "@/lib/schemas";
import { cn } from "@/lib/cn";

/**
 * 16:9 slide surface. Content inside is sized in `cqw` (container query width) units so the same
 * slide is readable on the projector, in the editor preview and in thumbnails.
 */
export function SlideFrame({
  theme,
  children,
  className,
  label,
}: {
  theme: ThemeName;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      data-theme={theme}
      role="group"
      aria-label={label}
      className={cn(
        "@container relative aspect-video w-full overflow-hidden bg-(--slide-bg) text-(--slide-fg)",
        className,
      )}
    >
      <div className="absolute inset-0 flex flex-col p-[5cqw]">{children}</div>
    </div>
  );
}
