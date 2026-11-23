import type { ProgramStatus } from "@/lib/schemas";
import { Badge } from "@/components/ui/Card";

export const PROGRAM_STATUS_LABEL: Record<ProgramStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  ongoing: "Ongoing",
  completed: "Completed",
  cancelled: "Cancelled",
};
const TONE = {
  draft: "neutral",
  scheduled: "navy",
  ongoing: "green",
  completed: "neutral",
  cancelled: "danger",
} as const;

export function ProgramStatusBadge({ status }: { status: ProgramStatus }) {
  return <Badge tone={TONE[status]}>{PROGRAM_STATUS_LABEL[status]}</Badge>;
}
