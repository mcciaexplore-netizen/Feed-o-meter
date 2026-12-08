/**
 * Adding participants from a spreadsheet (the backup when the registration portal is not connected).
 * Reads a CSV or Excel file, finds the columns by their usual names, cleans mobile numbers, and checks every row
 * BEFORE anything is saved, so the person sees what will happen. The list is then sent with the same endpoint the
 * portal uses (POST /programs/{id}/participants/sync). Nothing here talks to the network.
 */
import { cleanMobile } from "@/lib/rules/mobile";
import { normaliseText } from "@/lib/rules/text";

export const MAX_ROWS = 2000; // the sync endpoint's limit
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export type Field =
  | "name"
  | "mobile"
  | "email"
  | "employee_code"
  | "department"
  | "designation"
  | "registration_id"
  | "external_participant_id";

/** What each column may be called in a spreadsheet (compared after removing case, spaces and punctuation). */
const HEADERS: Record<Field, string[]> = {
  name: ["name", "full name", "fullname", "participant", "participant name", "employee name", "candidate name"],
  mobile: [
    "mobile",
    "mobile no",
    "mobile number",
    "mobile no.",
    "phone",
    "phone number",
    "contact",
    "contact number",
    "whatsapp",
    "whatsapp number",
    "cell",
  ],
  email: ["email", "e-mail", "email id", "email address", "mail"],
  employee_code: ["employee code", "emp code", "employee id", "emp id", "employee no", "staff id", "code"],
  department: ["department", "dept", "division"],
  designation: ["designation", "title", "job title", "role", "position"],
  registration_id: ["registration id", "registration", "reg id", "registration no", "group", "batch", "group id"],
  external_participant_id: ["participant id", "person id", "external id", "portal id", "external participant id"],
};
const squash = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const LOOKUP = new Map<string, Field>(
  (Object.entries(HEADERS) as [Field, string[]][]).flatMap(([field, names]) => names.map((n) => [squash(n), field])),
);

/** CSV text to rows. Handles quotes, line breaks inside quotes, a leading byte-order mark and ; or tab separators. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = [",", ";", "\t"].reduce(
    (best, c) => (firstLine.split(c).length > firstLine.split(best).length ? c : best),
    ",",
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
}

/** Read an uploaded file into rows of text. Excel files are read in the browser; nothing is uploaded. */
export async function readTable(file: File): Promise<string[][]> {
  if (file.size > MAX_FILE_BYTES) throw new Error("That file is too large. Keep it under 5 MB.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".txt")) return parseCsv(await file.text());
  if (name.endsWith(".xlsx")) {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheet = wb.worksheets[0];
    if (!sheet) throw new Error("That Excel file has no sheets.");
    const rows: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let c = 1; c <= row.cellCount; c++) cells.push(cellText(row.getCell(c).value).trim());
      if (cells.some((x) => x !== "")) rows.push(cells);
    });
    return rows;
  }
  if (name.endsWith(".xls"))
    throw new Error("Old .xls files are not supported. Save the file as .xlsx or .csv and try again.");
  throw new Error("Choose an Excel (.xlsx) or CSV (.csv) file.");
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { text?: unknown; richText?: { text: string }[]; result?: unknown; hyperlink?: string };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text !== undefined) return cellText(o.text);
    if (o.result !== undefined) return cellText(o.result);
    return "";
  }
  return String(v);
}

export type Columns = Partial<Record<Field, number>>;

/** Which column is which, from the header row. */
export function detectColumns(header: string[]): Columns {
  const out: Columns = {};
  header.forEach((h, i) => {
    const field = LOOKUP.get(squash(h));
    if (field && out[field] === undefined) out[field] = i;
  });
  return out;
}

export type RowStatus = "new" | "update" | "skip" | "error";
export interface ImportRow {
  /** Line in the file (the header is line 1). */
  line: number;
  name: string;
  mobile: string | null;
  rawMobile: string;
  email: string | null;
  employee_code: string | null;
  department: string | null;
  designation: string | null;
  registration_id: string | null;
  external_participant_id: string | null;
  status: RowStatus;
  /** Why it cannot be imported, or what will happen. */
  note: string | null;
}

export interface Checked {
  rows: ImportRow[];
  columns: Columns;
  /** A problem with the file as a whole (no header, no name column...). Rows are empty then. */
  fileProblem: string | null;
  counts: Record<RowStatus, number>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const personKey = (name: string, mobile: string) => `${normaliseText(name)}|${mobile}`;

/**
 * Check every row. `existing` is who is already in the program, so people listed again show as "will update"
 * and nobody is added twice. A shared mobile number is fine: each person stays separate.
 */
export function checkRows(table: string[][], existing: { name: string; mobile: string }[] = []): Checked {
  const empty = (fileProblem: string): Checked => ({
    rows: [],
    columns: {},
    fileProblem,
    counts: { new: 0, update: 0, skip: 0, error: 0 },
  });
  if (table.length === 0) return empty("The file is empty.");
  const columns = detectColumns(table[0]!);
  if (columns.name === undefined || columns.mobile === undefined)
    return empty(
      `The first row must name the columns. We need a Name column and a Mobile column (found: ${table[0]!.filter(Boolean).join(", ") || "nothing"}).`,
    );
  const body = table.slice(1);
  if (body.length === 0) return empty("The file has a header but no people.");
  if (body.length > MAX_ROWS) return empty(`That is ${body.length} rows. Import at most ${MAX_ROWS} at a time.`);

  const known = new Set(existing.map((e) => personKey(e.name, e.mobile)));
  const seen = new Set<string>();
  const sharing = new Map<string, Set<string>>();
  const mobiles = (m: string) => sharing.get(m) ?? sharing.set(m, new Set()).get(m)!;
  for (const e of existing) mobiles(e.mobile).add(normaliseText(e.name));

  const get = (cells: string[], f: Field) => {
    const i = columns[f];
    const v = i === undefined ? "" : (cells[i] ?? "").trim();
    return v === "" ? null : v;
  };
  const rows: ImportRow[] = body.map((cells, i) => {
    const name = (get(cells, "name") ?? "").replace(/\s+/g, " ");
    const rawMobile = get(cells, "mobile") ?? "";
    const mobile = cleanMobile(rawMobile);
    const email = get(cells, "email");
    const row: ImportRow = {
      line: i + 2,
      name,
      mobile,
      rawMobile,
      email,
      employee_code: get(cells, "employee_code"),
      department: get(cells, "department"),
      designation: get(cells, "designation"),
      registration_id: get(cells, "registration_id"),
      external_participant_id: get(cells, "external_participant_id"),
      status: "new",
      note: null,
    };
    const fail = (note: string) => {
      row.status = "error";
      row.note = note;
      return row;
    };
    if (!name) return fail("Name is missing.");
    if (!rawMobile) return fail("Mobile number is missing.");
    if (!mobile) return fail(`"${rawMobile}" is not a valid 10-digit mobile number.`);
    if (email && !EMAIL.test(email)) return fail(`"${email}" is not a valid email address.`);
    const key = personKey(name, mobile);
    if (seen.has(key)) {
      row.status = "skip";
      row.note = "Listed twice in this file: only the first is used.";
      return row;
    }
    seen.add(key);
    mobiles(mobile).add(normaliseText(name));
    if (known.has(key)) {
      row.status = "update";
      row.note = "Already in this program: their details will be updated.";
    }
    return row;
  });
  // numbers used by several different people: not a problem, but worth saying
  for (const r of rows)
    if (r.mobile && r.status !== "error" && r.status !== "skip") {
      const n = (sharing.get(r.mobile)?.size ?? 1) - 1;
      if (n > 0)
        r.note = `${r.note ? `${r.note} ` : ""}${n} other ${n === 1 ? "person uses" : "people use"} this number. Each person is kept separate.`;
    }
  const counts: Checked["counts"] = { new: 0, update: 0, skip: 0, error: 0 };
  for (const r of rows) counts[r.status] += 1;
  return { rows, columns, fileProblem: null, counts };
}

export interface SyncItem {
  registration_id?: string | null;
  external_participant_id?: string | null;
  full_name: string;
  mobile: string;
  email?: string | null;
  employee_code?: string | null;
  department?: string | null;
  designation?: string | null;
}

/** The rows that will be saved, in the shape of the sync endpoint. */
export function toSyncItems(rows: ImportRow[]): SyncItem[] {
  return rows
    .filter((r) => r.status === "new" || r.status === "update")
    .map((r) => ({
      registration_id: r.registration_id,
      external_participant_id: r.external_participant_id,
      full_name: r.name,
      mobile: r.mobile!,
      email: r.email,
      employee_code: r.employee_code,
      department: r.department,
      designation: r.designation,
    }));
}

/** A sample file people can fill in. */
export function templateCsv(): string {
  return (
    "﻿" +
    [
      "Name,Mobile,Email,Employee code,Department,Designation,Registration ID",
      "Rahul Sharma,9876543210,rahul.sharma@example.com,EMP001,Sales,Executive,REG-001",
      "Priya Patil,+91 98220 12345,,EMP002,HR,Manager,REG-001",
    ].join("\r\n") +
    "\r\n"
  );
}
