/** Programs page date filter: From/To match the day a program STARTS (not any program running during that range). */
import { beforeEach, describe, expect, it } from "vitest";
import type { MockDb } from "./db";
import type { Ctx } from "./http";
import { adminHandlers } from "./handlers/admin";
import { buildSeed } from "./seed";

let d: MockDb;

function addProgram(title: string, start_date: string, end_date: string) {
  const base = d.programs[0]!;
  d.programs.push({ ...base, id: `date-filter-${title}`, external_program_id: null, title, start_date, end_date });
}

function titles(query: Record<string, string>) {
  const ctx = {
    req: new Request("http://localhost/t"),
    d,
    params: {},
    query,
    body: undefined,
    admin: d.admin_users[0]!,
    participant: null,
    ip: "10.9.1.1",
    baseUrl: "http://localhost:3000",
  } as unknown as Ctx;
  const page = adminHandlers.listPrograms!(ctx) as { items: { title: string }[] };
  return page.items.map((p) => p.title).filter((t) => t.startsWith("DF "));
}

beforeEach(() => {
  d = buildSeed();
  addProgram("DF one-day", "2031-03-22", "2031-03-22");
  addProgram("DF multi-day", "2031-03-22", "2031-03-24");
  addProgram("DF ongoing course", "2031-03-05", "2031-06-20"); // began earlier and still running on the 22nd
});

describe("programs date filter", () => {
  it("lists only programs that start on the chosen day", () => {
    expect(titles({ from: "2031-03-22", to: "2031-03-22" }).sort()).toEqual(["DF multi-day", "DF one-day"]);
  });

  it("lists nothing for a day when no program starts, even if an ongoing course is running", () => {
    expect(titles({ from: "2031-03-21", to: "2031-03-21" })).toEqual([]);
    expect(titles({ from: "2031-03-23", to: "2031-03-23" })).toEqual([]); // the multi-day program is still on, but started on the 22nd
  });

  it("a range lists every program starting inside it", () => {
    expect(titles({ from: "2031-03-01", to: "2031-03-31" })).toHaveLength(3);
    expect(titles({ from: "2031-03-06", to: "2031-03-31" }).sort()).toEqual(["DF multi-day", "DF one-day"]);
    expect(titles({ to: "2031-03-10" })).toEqual(["DF ongoing course"]);
    expect(titles({ from: "2031-03-23" })).toEqual([]);
  });
});
