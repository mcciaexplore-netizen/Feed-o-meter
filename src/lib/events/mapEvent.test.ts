/** Reading the events API reply: the shapes it may have, the field names, the dates, and what is skipped. */
import { describe, expect, it } from "vitest";
import { mapEvents, toDate } from "./mapEvent";

const one = {
  event_id: 3172,
  title: "Effective Communication",
  start_date: "2026-12-12",
  end_date: "2026-12-13",
  venue: "MCCIA Trade Tower, Pune",
};

describe("where the list of events is", () => {
  it("accepts a plain list, a wrapper, a wrapper inside a wrapper, and a page of many", () => {
    for (const payload of [
      [one],
      { events: [one] },
      { results: [one] },
      { data: [one] },
      { items: [one] },
      { success: true, data: { events: [one] } },
      { count: 40, next: null, previous: null, results: [one] },
    ])
      expect(mapEvents(payload).events.map((e) => e.event_id)).toEqual(["3172"]);
  });

  it("says plainly when there is no list", () => {
    for (const payload of [{}, null, "text", 5, { message: "ok" }]) {
      const r = mapEvents(payload);
      expect(r.events).toEqual([]);
      expect(r.problems[0]).toMatch(/no list of events/);
    }
  });

  it("returns the address of the next page, also from links.next", () => {
    expect(mapEvents({ results: [one], next: "https://x.test/events/?page=2" }).next).toBe(
      "https://x.test/events/?page=2",
    );
    expect(mapEvents({ results: [one], links: { next: "/events/?page=3" } }).next).toBe("/events/?page=3");
    expect(mapEvents({ results: [one], next: null }).next).toBeNull();
  });
});

/** Four real events, copied from the reply of https://mcciapune.com/events/api/feedback/events/ on 14 December 2026. */
const realReply = {
  success: true,
  events: [
    {
      event_id: 3139,
      event_name: "12th Module : Industry 4.0 and AI in Supply Chain Management",
      start_time: "2027-03-20T11:00:00+05:30",
      end_time: "2027-03-20T17:00:00+05:30",
    },
    {
      event_id: 3055,
      event_name: "Pune International Business Summit 2027",
      start_time: "2027-02-17T09:00:00+05:30",
      end_time: "2027-02-18T18:00:00+05:30",
    },
    {
      event_id: 141,
      event_name: "Half day Seminar on Understanding E Way Bill provi",
      start_time: "2018-03-03T18:30:00+05:30",
      end_time: "2018-03-03T20:00:00+05:30",
    },
    {
      event_id: 2947,
      event_name: "MDP Program Module: 8 on AI, Technology & Innovation for Business Transformation",
      start_time: "2027-01-23T15:00:00+05:30",
      end_time: "2027-01-30T19:00:00+05:30",
    },
  ],
};

describe("the real reply of the MCCIA events API", () => {
  it("reads event_id, event_name, start_time and end_time, with the dates in India", () => {
    const r = mapEvents(realReply);
    expect(r).toMatchObject({ skipped: 0, problems: [], next: null });
    expect(r.events).toHaveLength(4);
    expect(r.events[0]).toEqual({
      event_id: "3139",
      title: "12th Module : Industry 4.0 and AI in Supply Chain Management",
      start_date: "2027-03-20",
      end_date: "2027-03-20",
      venue: null,
      delivery_mode: "in_person",
      cancelled: false,
    });
    expect(r.events[1]).toMatchObject({ start_date: "2027-02-17", end_date: "2027-02-18" });
    expect(r.events[3]).toMatchObject({ start_date: "2027-01-23", end_date: "2027-01-30" });
    expect(r.events[2]).toMatchObject({ event_id: "141", start_date: "2018-03-03" });
  });
});

describe("the facts of an event", () => {
  it("reads the usual field names and also other names for the same facts", () => {
    const [a] = mapEvents([one]).events;
    expect(a).toEqual({
      event_id: "3172",
      title: "Effective Communication",
      start_date: "2026-12-12",
      end_date: "2026-12-13",
      venue: "MCCIA Trade Tower, Pune",
      delivery_mode: "in_person",
      cancelled: false,
    });
    const [b] = mapEvents([
      { id: "77", name: "  Export   Basics ", from_date: "05/01/2027", location: { name: "Hall B" } },
    ]).events;
    expect(b).toMatchObject({
      event_id: "77",
      title: "Export Basics",
      start_date: "2027-01-05",
      end_date: "2027-01-05",
      venue: "Hall B",
    });
  });

  it("an end date missing or before the start becomes the start date", () => {
    expect(mapEvents([{ ...one, end_date: undefined }]).events[0]!.end_date).toBe("2026-12-12");
    expect(mapEvents([{ ...one, end_date: "2026-12-01" }]).events[0]!.end_date).toBe("2026-12-12");
  });

  it("knows online events and cancelled events", () => {
    expect(mapEvents([{ ...one, is_online: true }]).events[0]!.delivery_mode).toBe("online");
    expect(mapEvents([{ ...one, mode: "Online (Zoom)" }]).events[0]!.delivery_mode).toBe("online");
    expect(mapEvents([{ ...one, event_type: "Classroom" }]).events[0]!.delivery_mode).toBe("in_person");
    expect(mapEvents([{ ...one, status: "Cancelled" }]).events[0]!.cancelled).toBe(true);
    expect(mapEvents([{ ...one, is_cancelled: true }]).events[0]!.cancelled).toBe(true);
    expect(mapEvents([{ ...one, status: "Published" }]).events[0]!.cancelled).toBe(false);
  });

  it("skips what cannot be used and says why, never guessing", () => {
    const r = mapEvents([
      one,
      { ...one, event_id: "CBP-1" },
      { ...one, event_id: 5, title: "" },
      { ...one, event_id: 6, start_date: "soon" },
      { ...one, event_id: 0 },
      "not a record",
      { ...one }, // the same id again
    ]);
    expect(r.events.map((e) => e.event_id)).toEqual(["3172"]);
    expect(r.skipped).toBe(6);
    expect(r.problems.join("\n")).toMatch(
      /not a number[\s\S]*no title[\s\S]*no start date[\s\S]*not an event record[\s\S]*twice/,
    );
  });

  it("lists at most ten problems", () => {
    const r = mapEvents(Array.from({ length: 30 }, () => ({ title: "x" })));
    expect(r.skipped).toBe(30);
    expect(r.problems).toHaveLength(10);
  });
});

describe("dates", () => {
  it("takes a plain date as written and reads day-first dates the Indian way", () => {
    expect(toDate("2026-12-12")).toBe("2026-12-12");
    expect(toDate("12-12-2026")).toBe("2026-12-12");
    expect(toDate("5/1/2027")).toBe("2027-01-05");
    expect(toDate("2026-12-12T09:00:00")).toBe("2026-12-12"); // no time zone: as written
  });
  it("turns a time with a time zone into the date in India", () => {
    expect(toDate("2026-12-12T20:00:00Z")).toBe("2026-12-13"); // 01:30 the next morning in India
    expect(toDate("2026-12-12T10:00:00+05:30")).toBe("2026-12-12");
    expect(toDate("2026-12-12T00:10:00+05:30")).toBe("2026-12-12");
  });
  it("refuses dates that do not exist", () => {
    for (const bad of ["2026-02-30", "31/04/2026", "2026-13-01", "", "tomorrow", "12 Dec 2026"])
      expect(toDate(bad)).toBeNull();
    expect(toDate(20261212)).toBeNull();
  });
});
