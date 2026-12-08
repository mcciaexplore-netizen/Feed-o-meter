/** Exports: the Excel and CSV files hold exactly what the report screen shows. */
import ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";
import type { SessionReport } from "@/lib/schemas";
import { reportHandlers } from "@/mock/handlers/reports";
import { buildSeed } from "@/mock/seed";
import type { MockDb } from "@/mock/db";
import type { Ctx } from "@/mock/http";
import { csvField, toCsv } from "./csv";
import { fileSafe } from "./download";
import { istStamp, nonRespondersTable, rawResponsesTable, sessionTable, slideSummary } from "./tables";
import { sessionWorkbook, sheetName } from "./xlsx";

let d: MockDb;
let report: SessionReport;
let quizReport: SessionReport;

function build(sessionId: string) {
  const ctx = {
    req: new Request("http://localhost/t"),
    d,
    params: { id: sessionId },
    query: {},
    body: undefined,
    admin: d.admin_users[0]!,
    participant: null,
    ip: "10.6.0.1",
    baseUrl: "http://localhost:3000",
  } as Ctx;
  return reportHandlers.sessionReport!(ctx) as SessionReport;
}

beforeAll(() => {
  d = buildSeed();
  const program = d.programs.find((p) => p.title === "Leadership Essentials for First-Time Managers")!;
  report = build(d.sessions.find((s) => s.program_id === program.id && s.title.includes("Feedback"))!.id);
  quizReport = build(d.sessions.find((s) => s.program_id === program.id && s.title.includes("Quiz"))!.id);
});

describe("csv", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("a, b")).toBe('"a, b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("two\nlines")).toBe('"two\nlines"');
    expect(csvField(null)).toBe("");
    expect(csvField(true)).toBe("Yes");
    expect(csvField(4.5)).toBe("4.5");
  });

  it("stops answers that start like a formula from running in Excel", () => {
    expect(csvField('=HYPERLINK("http://bad")')).toBe('"\'=HYPERLINK(""http://bad"")"');
    expect(csvField("+91 98765 43210")).toBe("'+91 98765 43210");
    expect(csvField("-5")).toBe("'-5");
    expect(csvField(-5)).toBe("-5"); // real numbers stay numbers
  });

  it("starts with a byte-order mark and has one line per row plus the header", () => {
    const t = sessionTable(report);
    const csv = toCsv(t);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    // no row in this data holds a line break, so lines = header + rows
    expect(csv.trimEnd().split("\r\n").length).toBe(t.rows.length + 1);
  });
});

describe("tables", () => {
  it("every row has as many cells as the header", () => {
    for (const t of [
      sessionTable(report),
      sessionTable(quizReport),
      rawResponsesTable(report),
      nonRespondersTable(report),
    ])
      for (const row of t.rows) expect(row.length).toBe(t.header.length);
  });

  it("quiz sessions get points and rank columns; feedback sessions do not", () => {
    expect(sessionTable(quizReport).header).toEqual(expect.arrayContaining(["Total points", "Rank"]));
    expect(sessionTable(report).header).not.toContain("Total points");
  });

  it("the people table has one row per person and shows their own mobile and company", () => {
    const t = sessionTable(report);
    expect(t.rows.length).toBe(report.rows.length);
    const mobileCol = t.header.indexOf("Mobile");
    const companyCol = t.header.indexOf("Company");
    t.rows.forEach((cells, i) => {
      expect(cells[mobileCol]).toBe(report.rows[i]!.participant.mobile);
      expect(cells[companyCol]).toBe(report.rows[i]!.participant.company_name ?? "");
    });
  });

  it("raw responses hold one row per stored answer", () => {
    const stored = d.responses.filter((r) => r.session_id === report.session.id).length;
    expect(rawResponsesTable(report).rows.length).toBe(stored);
  });

  it("times are shown in India time", () => {
    expect(istStamp("2026-12-13T10:30:00.000Z")).toBe("2026-12-13 16:00");
    expect(istStamp(null)).toBe("");
  });

  it("summarises each kind of result", () => {
    const kinds = new Set<string>();
    for (const s of [...report.slides, ...quizReport.slides]) {
      const t = slideSummary(s.results);
      if (t) {
        kinds.add(s.results!.type);
        for (const row of t.rows) expect(row.length).toBe(t.header.length);
      }
    }
    expect(kinds.has("scales")).toBe(true);
    expect(kinds.has("quiz_select")).toBe(true);
  });
});

describe("excel", () => {
  it("makes safe, unique sheet names", () => {
    const taken = new Set<string>();
    expect(sheetName("Q1: How do you rate [this]?", taken)).toBe("Q1 How do you rate this");
    const long = "A very long question title that goes past the limit";
    const a = sheetName(long, taken);
    const b = sheetName(long, taken);
    expect(a.length).toBeLessThanOrEqual(31);
    expect(b.length).toBeLessThanOrEqual(31);
    expect(a).not.toBe(b);
    expect(fileSafe("Day 1 Feedback / ABC Pvt Ltd")).toBe("Day-1-Feedback-ABC-Pvt-Ltd");
  });

  it("the workbook holds the same people and answers as the screen", async () => {
    const blob = await sessionWorkbook(report);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await blob.arrayBuffer());
    const names = wb.worksheets.map((w) => w.name);
    expect(names).toEqual(expect.arrayContaining(["Summary", "Responses", "Not responded", "Raw responses"]));
    expect(names.some((n) => n.startsWith("Q1 "))).toBe(true);

    const screen = sessionTable(report);
    const sheet = wb.getWorksheet("Responses")!;
    expect(sheet.rowCount).toBe(screen.rows.length + 1);
    expect(sheet.getRow(1).values).toEqual([undefined, ...screen.header]);
    const nameCol = screen.header.indexOf("Name") + 1;
    expect(sheet.getRow(2).getCell(nameCol).value).toBe(screen.rows[0]![0]);
    expect(wb.getWorksheet("Raw responses")!.rowCount).toBe(rawResponsesTable(report).rows.length + 1);
  });

  it("keeps an answer that starts with = as plain text, not a formula", async () => {
    const row = report.rows.find((r) => r.answers.some((a) => a.display))!;
    const copy: SessionReport = structuredClone(report);
    const target = copy.rows.find((r) => r.participant.id === row.participant.id)!;
    target.answers[0]!.display = "=1+1";
    const blob = await sessionWorkbook(copy);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await blob.arrayBuffer());
    const raw = wb.getWorksheet("Raw responses")!;
    let found: unknown = null;
    raw.eachRow((r) => {
      const v = r.getCell(8).value;
      if (v === "=1+1") found = v;
    });
    expect(found).toBe("=1+1"); // stored as text (a formula would be an object with a "formula" field)
  });
});
