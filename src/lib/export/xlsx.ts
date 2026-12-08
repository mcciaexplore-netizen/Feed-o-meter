/**
 * Excel files, built in the browser from the same tables the report screens show.
 * ExcelJS is loaded only when someone presses Export, so it never slows the report pages.
 */
import type { Workbook, Worksheet } from "exceljs";
import type { CompanyReport, ProgramReport, SessionReport, TrainerReport } from "@/lib/schemas";
import { APP_NAME } from "@/lib/brand";
import { isResponseType } from "@/lib/schemas";
import {
  companyTables,
  nonRespondersTable,
  programTables,
  rawResponsesTable,
  sessionTable,
  slideResponsesTable,
  slideSummary,
  slideTitle,
  totalsTable,
  trainerTables,
  type Table,
} from "./tables";

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function newWorkbook(): Promise<Workbook> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = APP_NAME;
  wb.created = new Date();
  return wb;
}

/** Excel sheet names: at most 31 characters, none of  [ ] : * ? / \  and unique within the file. */
export function sheetName(wanted: string, taken: Set<string>): string {
  const base = (
    wanted
      .replace(/[[\]:*?/\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Sheet"
  ).slice(0, 31);
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
  taken.add(name.toLowerCase());
  return name;
}

/** Write a table at `row` (1-based). Returns the next free row, leaving one blank row after it. */
function writeTable(sheet: Worksheet, table: Table, row: number, heading?: string): number {
  let r = row;
  if (heading) {
    const h = sheet.getRow(r++);
    h.getCell(1).value = heading;
    h.getCell(1).font = { bold: true, size: 13 };
  }
  const head = sheet.getRow(r++);
  table.header.forEach((text, i) => {
    const c = head.getCell(i + 1);
    c.value = text;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1F3A" } };
    c.alignment = { vertical: "middle", wrapText: true };
  });
  for (const cells of table.rows) {
    const line = sheet.getRow(r++);
    cells.forEach((v, i) => {
      line.getCell(i + 1).value = v === "" ? null : v;
    });
  }
  return r + 1;
}

function fitColumns(sheet: Worksheet, max = 60) {
  sheet.columns.forEach((col, i) => {
    let width = 10;
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const v = row.getCell(i + 1).value;
      const len = v === null || v === undefined ? 0 : String(typeof v === "object" ? "" : v).length;
      if (len > width) width = len;
    });
    col.width = Math.min(max, width + 2);
  });
}

function tableSheet(wb: Workbook, taken: Set<string>, table: Table, name = table.title) {
  const sheet = wb.addWorksheet(sheetName(name, taken));
  writeTable(sheet, table, 1);
  sheet.views = [{ state: "frozen", ySplit: 1, xSplit: 1 }];
  fitColumns(sheet);
  return sheet;
}

async function toBlob(wb: Workbook) {
  return new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_MIME });
}

/** Summary, the people table, one sheet per question, who has not answered, and every raw answer. */
export async function sessionWorkbook(r: SessionReport): Promise<Blob> {
  const wb = await newWorkbook();
  const taken = new Set<string>();
  const summary = wb.addWorksheet(sheetName("Summary", taken));
  writeTable(summary, totalsTable(r), 1);
  fitColumns(summary);

  tableSheet(wb, taken, sessionTable(r), "Responses");

  r.slides.forEach((entry, i) => {
    if (!isResponseType(entry.slide.type) && entry.slide.type !== "qna" && entry.slide.type !== "leaderboard") return;
    const sheet = wb.addWorksheet(sheetName(`Q${i + 1} ${entry.slide.title}`, taken));
    let row = 1;
    sheet.getRow(row++).getCell(1).value = slideTitle(entry, i);
    sheet.getRow(1).getCell(1).font = { bold: true, size: 14 };
    row++;
    const summaryTable = slideSummary(entry.results);
    if (summaryTable) row = writeTable(sheet, summaryTable, row, "Combined results");
    if (isResponseType(entry.slide.type))
      row = writeTable(sheet, slideResponsesTable(r, entry.slide.id), row, "Who answered what");
    fitColumns(sheet);
  });

  tableSheet(wb, taken, nonRespondersTable(r), "Not responded");
  tableSheet(wb, taken, rawResponsesTable(r), "Raw responses");
  return toBlob(wb);
}

export async function programWorkbook(r: ProgramReport): Promise<Blob> {
  const wb = await newWorkbook();
  const taken = new Set<string>();
  for (const t of programTables(r)) tableSheet(wb, taken, t);
  return toBlob(wb);
}

export async function trainerWorkbook(r: TrainerReport): Promise<Blob> {
  const wb = await newWorkbook();
  const taken = new Set<string>();
  for (const t of trainerTables(r)) tableSheet(wb, taken, t);
  return toBlob(wb);
}

export async function companyWorkbook(r: CompanyReport): Promise<Blob> {
  const wb = await newWorkbook();
  const taken = new Set<string>();
  for (const t of companyTables(r)) tableSheet(wb, taken, t);
  return toBlob(wb);
}
