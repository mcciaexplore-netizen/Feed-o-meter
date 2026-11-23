import { describe, expect, it } from "vitest";
import { cleanMobile } from "./mobile";
import { competitionRanks, isSelectCorrect, isWithinQuizTime, quizPoints } from "./scoring";
import {
  containsProfanity,
  leaderboardName,
  matchesAcceptedAnswer,
  nameMatch,
  normaliseText,
  pickByName,
  wordCloudEntry,
} from "./text";

describe("cleanMobile", () => {
  it.each([
    ["9876543210", "9876543210"],
    ["+91 98765 43210", "9876543210"],
    ["+91-98765-43210", "9876543210"],
    ["919876543210", "9876543210"],
    ["09876543210", "9876543210"],
    ["(098) 765-43210", "9876543210"],
    ["0091 9876543210", null],
    ["12345", null],
    ["5876543210", null],
    ["", null],
  ])("%s → %s", (input, expected) => {
    expect(cleanMobile(input)).toBe(expected);
  });
});

describe("quizPoints", () => {
  const base = { isCorrect: true, timeLimitSec: 20, pointsEnabled: true, speedBonus: true };
  it("gives 1000 for an instant correct answer", () => {
    expect(quizPoints({ ...base, responseTimeMs: 0 })).toBe(1000);
  });
  it("follows round(500 + 500 * (1 - t / limit))", () => {
    expect(quizPoints({ ...base, responseTimeMs: 5000 })).toBe(875);
    expect(quizPoints({ ...base, responseTimeMs: 10000 })).toBe(750);
    expect(quizPoints({ ...base, responseTimeMs: 13333 })).toBe(667);
  });
  it("gives 500 at the limit and inside the 1 s grace", () => {
    expect(quizPoints({ ...base, responseTimeMs: 20000 })).toBe(500);
    expect(quizPoints({ ...base, responseTimeMs: 20900 })).toBe(500);
  });
  it("gives 0 when late, wrong or points are off", () => {
    expect(quizPoints({ ...base, responseTimeMs: 21001 })).toBe(0);
    expect(quizPoints({ ...base, isCorrect: false, responseTimeMs: 100 })).toBe(0);
    expect(quizPoints({ ...base, pointsEnabled: false, responseTimeMs: 100 })).toBe(0);
  });
  it("rounds exact .5 results UP (worked examples in BACKEND-RULES.md)", () => {
    expect(quizPoints({ ...base, responseTimeMs: 20 })).toBe(1000); // 999.5
    expect(quizPoints({ ...base, responseTimeMs: 13340 })).toBe(667); // 666.5
    expect(quizPoints({ ...base, responseTimeMs: 13360 })).toBe(666); // 666.0
    expect(quizPoints({ ...base, timeLimitSec: 5, responseTimeMs: 1285 })).toBe(872); // 871.5
    expect(quizPoints({ ...base, timeLimitSec: 30, responseTimeMs: 29970 })).toBe(501); // 500.5
  });
  it("matches exact half-up rounding for every millisecond of every allowed time limit", () => {
    // exact reference with BigInt-free integer math on 2x scaled values: round_half_up(v) where v = 500 * (2L - t) / L
    let mismatches = 0;
    for (const limitSec of [5, 7, 13, 20, 29, 30, 60, 97, 120]) {
      const L = limitSec * 1000;
      for (let t = 0; t <= L; t++) {
        const num = 500 * (2 * L - t); // v = num / L
        const floorV = Math.floor(num / L);
        const rem2 = 2 * (num - floorV * L); // compare fractional part with 1/2 exactly
        const expected = rem2 >= L ? floorV + 1 : floorV;
        if (quizPoints({ ...base, timeLimitSec: limitSec, responseTimeMs: t }) !== expected) mismatches++;
      }
    }
    expect(mismatches).toBe(0);
  });
  it("gives a flat 1000 without speed bonus", () => {
    expect(quizPoints({ ...base, speedBonus: false, responseTimeMs: 19000 })).toBe(1000);
  });
  it("accepts answers up to ends_at + 1 s", () => {
    expect(isWithinQuizTime(11000, 10000)).toBe(true);
    expect(isWithinQuizTime(11001, 10000)).toBe(false);
  });
});

describe("isSelectCorrect", () => {
  it("needs the exact correct set", () => {
    expect(isSelectCorrect(["a"], ["a"])).toBe(true);
    expect(isSelectCorrect(["a", "b"], ["b", "a"])).toBe(true);
    expect(isSelectCorrect(["a"], ["a", "b"])).toBe(false);
    expect(isSelectCorrect(["a", "c"], ["a"])).toBe(false);
    expect(isSelectCorrect([], [])).toBe(false);
  });
});

describe("competitionRanks", () => {
  it("ranks 1, 2, 2, 4", () => {
    const r = competitionRanks([
      { id: "a", points: 10 },
      { id: "b", points: 30 },
      { id: "c", points: 20 },
      { id: "d", points: 20 },
    ]);
    expect(r.map((x) => [x.id, x.rank])).toEqual([
      ["b", 1],
      ["c", 2],
      ["d", 2],
      ["a", 4],
    ]);
  });
});

describe("text", () => {
  it("normalises case and spaces", () => {
    expect(normaliseText("  Active   LISTENING ")).toBe("active listening");
    expect(matchesAcceptedAnswer(" active  listening", ["Active Listening"])).toBe(true);
    expect(matchesAcceptedAnswer("", ["x"])).toBe(false);
  });
  it("builds leaderboard names", () => {
    expect(leaderboardName("Rahul Sharma")).toBe("Rahul S.");
    expect(leaderboardName("Priya Anil deshmukh")).toBe("Priya D.");
    expect(leaderboardName("Sneha")).toBe("Sneha");
  });
  it("limits word cloud words", () => {
    expect(wordCloudEntry(" very  useful ", 3)).toBe("very useful");
    expect(wordCloudEntry("one two three four", 3)).toBeNull();
  });
  it("detects profanity", () => {
    expect(containsProfanity("what the Fuck")).toBe(true);
    expect(containsProfanity("Scunthorpe")).toBe(false);
  });
});

describe("name matching for shared mobile numbers", () => {
  it("compares names ignoring case, spaces and punctuation", () => {
    expect(nameMatch("  rahul   SHARMA ", "Rahul Sharma")).toBe("exact");
    expect(nameMatch("Rahul S. Sharma", "rahul s sharma")).toBe("exact");
    expect(nameMatch("Rahul", "Rahul Sharma")).toBe("first");
    expect(nameMatch("Priya", "Rahul Sharma")).toBe("none");
  });
  it("picks one person only when the name settles it", () => {
    const people = [{ n: "Rahul Sharma" }, { n: "Rahul Patil" }, { n: "Priya Kale" }];
    expect(pickByName("rahul patil", people, (p) => p.n)?.n).toBe("Rahul Patil");
    expect(pickByName("Priya", people, (p) => p.n)?.n).toBe("Priya Kale");
    expect(pickByName("Rahul", people, (p) => p.n)).toBeNull(); // two Rahuls: unclear
    expect(pickByName("Sonali", people, (p) => p.n)).toBeNull();
  });
});
