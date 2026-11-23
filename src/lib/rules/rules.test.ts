import { describe, expect, it } from "vitest";
import { cleanMobile } from "./mobile";
import { competitionRanks, isSelectCorrect, isWithinQuizTime, quizPoints } from "./scoring";
import { containsProfanity, leaderboardName, matchesAcceptedAnswer, normaliseText, wordCloudEntry } from "./text";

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
