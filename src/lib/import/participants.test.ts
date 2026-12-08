/** Importing a list of participants: reading files, finding columns, and checking every row before saving. */
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { MAX_ROWS, checkRows, detectColumns, parseCsv, readTable, templateCsv, toSyncItems } from "./participants";

const table = (...rows: string[][]) => rows;
const H = ["Name", "Mobile", "Email", "Employee Code", "Department", "Designation", "Registration ID"];

describe("reading CSV", () => {
  it("handles quotes, commas inside quotes, line breaks and a byte-order mark", () => {
    const csv =
      '﻿Name,Mobile,Department\r\n"Sharma, Rahul",9876543210,"Sales\nand Marketing"\r\nPriya,9822012345,HR\r\n';
    expect(parseCsv(csv)).toEqual([
      ["Name", "Mobile", "Department"],
      ["Sharma, Rahul", "9876543210", "Sales\nand Marketing"],
      ["Priya", "9822012345", "HR"],
    ]);
  });

  it("reads files that use ; or tab between columns, and skips empty lines", () => {
    expect(parseCsv("Name;Mobile\nA;9822012345\n\n;\n")).toEqual([
      ["Name", "Mobile"],
      ["A", "9822012345"],
    ]);
    expect(parseCsv("Name\tMobile\nA\t9822012345")[1]).toEqual(["A", "9822012345"]);
  });

  it("the downloadable template can be read back by the importer", () => {
    const checked = checkRows(parseCsv(templateCsv()));
    expect(checked.fileProblem).toBeNull();
    expect(checked.counts).toEqual({ new: 2, update: 0, skip: 0, error: 0 });
  });
});

describe("finding the columns", () => {
  it("accepts the usual names, in any order and case", () => {
    expect(detectColumns(["MOBILE NO.", "Full Name", "e-mail", "Emp Code", "Dept", "Role", "Batch"])).toEqual({
      mobile: 0,
      name: 1,
      email: 2,
      employee_code: 3,
      department: 4,
      designation: 5,
      registration_id: 6,
    });
  });

  it("explains a file without a name or mobile column", () => {
    const r = checkRows(table(["Employee", "Phone2"], ["A", "1"]));
    expect(r.fileProblem).toMatch(/Name column and a Mobile column/);
    expect(r.rows).toEqual([]);
  });

  it("explains an empty file, a header with no people, and too many rows", () => {
    expect(checkRows([]).fileProblem).toMatch(/empty/);
    expect(checkRows(table(H)).fileProblem).toMatch(/no people/);
    const big = [H, ...Array.from({ length: MAX_ROWS + 1 }, (_, i) => [`P${i}`, "9822012345"])];
    expect(checkRows(big).fileProblem).toMatch(/at most/);
  });
});

describe("checking rows", () => {
  it("cleans mobile numbers in every common format", () => {
    const r = checkRows(
      table(
        H,
        ["A One", "+91 98765 43210"],
        ["B Two", "09876543211"],
        ["C Three", "98765-43212"],
        ["D Four", "919876543213"],
      ),
    );
    expect(r.rows.map((x) => x.mobile)).toEqual(["9876543210", "9876543211", "9876543212", "9876543213"]);
    expect(r.counts.new).toBe(4);
  });

  it("flags bad rows with a plain reason and keeps the good ones", () => {
    const r = checkRows(
      table(
        H,
        ["", "9876543210"],
        ["No Mobile", ""],
        ["Short", "12345"],
        ["Bad Mail", "9876543210", "not-an-email"],
        ["Fine", "9876543299"],
      ),
    );
    expect(r.rows.map((x) => x.status)).toEqual(["error", "error", "error", "error", "new"]);
    expect(r.rows[0]!.note).toMatch(/Name is missing/);
    expect(r.rows[1]!.note).toMatch(/Mobile number is missing/);
    expect(r.rows[2]!.note).toMatch(/not a valid 10-digit/);
    expect(r.rows[3]!.note).toMatch(/not a valid email/);
    expect(r.rows[0]!.line).toBe(2); // line numbers match the spreadsheet (the header is line 1)
  });

  it("a person listed twice is only used once", () => {
    const r = checkRows(table(H, ["Rahul Sharma", "9876543210"], ["rahul  SHARMA", "+91 98765 43210"]));
    expect(r.rows.map((x) => x.status)).toEqual(["new", "skip"]);
  });

  it("people already in the program are updated, not added again", () => {
    const r = checkRows(table(H, ["Rahul Sharma", "9876543210"], ["New Person", "9876543211"]), [
      { name: "Rahul Sharma", mobile: "9876543210" },
    ]);
    expect(r.rows.map((x) => x.status)).toEqual(["update", "new"]);
  });

  it("a shared number is fine: each person stays separate, and the row says so", () => {
    const r = checkRows(
      table(H, ["Mohan Rane", "9822000001"], ["Meera Kulkarni", "9822000001"], ["Nilesh Pawar", "9822000001"]),
    );
    expect(r.rows.map((x) => x.status)).toEqual(["new", "new", "new"]);
    expect(r.rows[0]!.note).toMatch(/2 other people use this number/);
    expect(toSyncItems(r.rows).length).toBe(3);
  });

  it("only rows that will be saved go to the sync", () => {
    const r = checkRows(
      table(
        H,
        ["Good", "9876543210", "g@example.com", "E1", "Sales", "Exec", "REG-1"],
        ["", "1"],
        ["Good", "9876543210"],
      ),
    );
    const items = toSyncItems(r.rows);
    expect(items).toEqual([
      {
        registration_id: "REG-1",
        external_participant_id: null,
        full_name: "Good",
        mobile: "9876543210",
        email: "g@example.com",
        employee_code: "E1",
        department: "Sales",
        designation: "Exec",
      },
    ]);
  });
});

describe("reading an Excel file", () => {
  async function xlsxFile(rows: (string | number | null)[][], name = "list.xlsx") {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("People");
    rows.forEach((r) => ws.addRow(r));
    const buf = await wb.xlsx.writeBuffer();
    return new File([buf as ArrayBuffer], name);
  }

  it("reads the first sheet, with mobile numbers stored as numbers", async () => {
    const t = await readTable(
      await xlsxFile([
        ["Name", "Mobile"],
        ["Rahul Sharma", 9876543210],
        [null, null],
        ["Priya Patil", "+91 98220 12345"],
      ]),
    );
    expect(t).toEqual([
      ["Name", "Mobile"],
      ["Rahul Sharma", "9876543210"],
      ["Priya Patil", "+91 98220 12345"],
    ]);
    expect(checkRows(t).counts.new).toBe(2);
  });

  it("refuses files it cannot read, with a plain message", async () => {
    await expect(readTable(new File(["x"], "list.xls"))).rejects.toThrow(/\.xlsx or \.csv/);
    await expect(readTable(new File(["x"], "list.pdf"))).rejects.toThrow(/Excel \(\.xlsx\) or CSV/);
  });

  it("reads a CSV file", async () => {
    const t = await readTable(new File(["Name,Mobile\nA,9822012345"], "list.csv"));
    expect(t).toEqual([
      ["Name", "Mobile"],
      ["A", "9822012345"],
    ]);
  });
});
