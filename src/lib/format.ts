/** Date and number formatting for India (Asia/Kolkata). */
const TZ = "Asia/Kolkata";

export function formatDate(isoDate: string): string {
  const d = isoDate.length === 10 ? new Date(`${isoDate}T00:00:00+05:30`) : new Date(isoDate);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
}

export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  const s = new Date(`${start}T00:00:00+05:30`);
  const e = new Date(`${end}T00:00:00+05:30`);
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear();
  if (sameMonth) return `${s.toLocaleDateString("en-IN", { day: "numeric", timeZone: TZ })} to ${formatDate(end)}`;
  return `${s.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: TZ })} to ${formatDate(end)}`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TZ,
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: TZ });
}

export const percent = (x: number | null | undefined) =>
  x === null || x === undefined ? "–" : `${Math.round(x * 100)}%`;
export const rating = (x: number | null | undefined, outOf = 5) =>
  x === null || x === undefined ? "–" : `${x.toFixed(2)} / ${outOf}`;

/** ISO → value for <input type="datetime-local"> in the browser's time zone (IST for MCCIA users). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value → ISO UTC (null when empty). */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
