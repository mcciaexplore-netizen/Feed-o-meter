import { PRODUCT_NAME } from "@/lib/brand";
import { cn } from "@/lib/cn";

/**
 * The official MCCIA logo (public/brand/mccia-logo.png, taken from mcciapune.com) followed by the product name.
 * The logo only exists in colour, so on a dark background (tone="light") it sits on a small white tab.
 * `stacked` puts the product name under the logo, for narrow places such as the admin sidebar.
 */
export function Logo({
  className,
  tone = "dark",
  showProduct = true,
  stacked = false,
}: {
  className?: string;
  tone?: "dark" | "light";
  showProduct?: boolean;
  stacked?: boolean;
}) {
  const onDark = tone === "light";
  const logo = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/mccia-logo.png" alt="MCCIA" width={268} height={72} className="h-8 w-auto shrink-0" />
  );
  return (
    <span className={cn("inline-flex gap-x-3 gap-y-2", stacked ? "flex-col items-start" : "items-center", className)}>
      {onDark ? <span className="rounded-lg bg-white px-2.5 py-1.5">{logo}</span> : logo}
      {showProduct && (
        <span
          className={cn(
            "flex items-center gap-1.5 font-heading text-sm font-semibold whitespace-nowrap sm:text-base",
            onDark ? "text-white" : "text-navy-900",
            !stacked && (onDark ? "border-l border-white/30 pl-3" : "border-l border-ink-300 pl-3"),
          )}
        >
          <BrandMark className="size-5 shrink-0" />
          {PRODUCT_NAME}
        </span>
      )}
    </span>
  );
}

/** The product mark: a speech bubble in MCCIA blue holding a small gauge (a feedback meter) in MCCIA green. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M5 3.5h14A2.5 2.5 0 0 1 21.5 6v9a2.5 2.5 0 0 1-2.5 2.5h-7.5L6.5 21v-3.5H5A2.5 2.5 0 0 1 2.5 15V6A2.5 2.5 0 0 1 5 3.5z"
        fill="none"
        stroke="#146CAA"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M7.8 12.6a4.2 4.2 0 0 1 8.4 0" fill="none" stroke="#18AB56" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M12 12.6 14.2 8.9" stroke="#146CAA" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="12.6" r="1.1" fill="#146CAA" />
    </svg>
  );
}

/** Client company logo shown next to MCCIA (per-program option). */
export function ClientLogo({ url, name, className }: { url: string | null; name: string; className?: string }) {
  if (!url) return <span className={cn("font-heading text-base font-semibold text-ink-600", className)}>{name}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={name} className={cn("h-8 w-auto object-contain", className)} />;
}
