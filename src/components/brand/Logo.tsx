import { cn } from "@/lib/cn";

const HAS_LOGO = process.env.NEXT_PUBLIC_HAS_LOGO === "true";

/**
 * MCCIA logo. Uses public/brand/mccia-logo.svg when it exists (detected at dev server start / build),
 * otherwise a text wordmark.
 */
export function Logo({
  className,
  tone = "dark",
  showProduct = true,
}: {
  className?: string;
  tone?: "dark" | "light";
  showProduct?: boolean;
}) {
  const fg = tone === "dark" ? "text-navy-900" : "text-white";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {HAS_LOGO ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/brand/mccia-logo.svg" alt="MCCIA" className="h-8 w-auto" />
      ) : (
        <span className={cn("font-heading text-xl font-extrabold tracking-tight", fg)} aria-label="MCCIA">
          MCCIA
        </span>
      )}
      {showProduct && (
        <span className={cn("font-heading flex items-center gap-1.5 text-lg font-semibold", fg)}>
          <PulseMark className="size-5" />
          Pulse
        </span>
      )}
    </span>
  );
}

/** Pulse mark: a heartbeat line in brand green with an amber dot. Our own mark, used as favicon too. */
export function PulseMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M2 13h4.5l2.2-5.5 3.6 11 2.6-7.5H22"
        fill="none"
        stroke="#2E8B57"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="19.5" cy="11" r="2.4" fill="#E8A33D" />
    </svg>
  );
}

/** Client company logo shown next to MCCIA (per-program option). */
export function ClientLogo({ url, name, className }: { url: string | null; name: string; className?: string }) {
  if (!url) return <span className={cn("font-heading text-ink-600 text-base font-semibold", className)}>{name}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={name} className={cn("h-8 w-auto object-contain", className)} />;
}
