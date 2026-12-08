import type { Cell, Table } from "./tables";

/**
 * One CSV field: quoted when it holds a comma, quote or line break. Text that starts with = + - or @ gets a leading
 * quote so Excel shows it as text and never runs it as a formula (people can type anything in a feedback answer).
 */
export function csvField(cell: Cell): string {
  if (cell === null || cell === undefined) return "";
  let s = typeof cell === "boolean" ? (cell ? "Yes" : "No") : String(cell);
  if (typeof cell === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The table as CSV text, with a byte-order mark so Excel opens Hindi and Marathi names correctly. */
export function toCsv(table: Pick<Table, "header" | "rows">): string {
  const lines = [table.header, ...table.rows].map((row) => row.map(csvField).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
