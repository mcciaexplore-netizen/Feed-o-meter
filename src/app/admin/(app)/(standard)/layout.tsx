import type { ReactNode } from "react";

/** Standard admin pages: centred, padded content, with room at the bottom for the Sync button. (The deck editor lives outside this group and uses the full width.) */
export default function StandardLayout({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 md:px-8 md:pt-8">{children}</div>;
}
