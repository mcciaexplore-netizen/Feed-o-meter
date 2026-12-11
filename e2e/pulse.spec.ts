/**
 * End-to-end test of the main flows, in a real browser, against the mock backend.
 * It follows the acceptance test in MCCIA-PULSE-BUILD-PROMPT.md section 12:
 *   quiz (phones follow, server scoring, late answers refused, leaderboard), self-paced feedback (resume, offline),
 *   the emailed feedback link (Development Team API), reports and Excel, privacy on the projector and for trainers,
 *   an invalid link, and the join code.
 * Run: npm run e2e     (see README, "Run the end-to-end test")
 */
import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import {
  BASE,
  adminPage,
  admin,
  api,
  devInfo,
  fillAndSubmit,
  answerCurrent,
  newSession,
  phone,
  program1,
  reset,
  template,
} from "./helpers";

/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: "serial" });
test.beforeEach(async () => {
  await reset();
});

test("quiz: phones follow the presenter, the server scores, late answers are refused, the leaderboard is right", async ({
  browser,
}) => {
  const a = await admin();
  const { program, people } = await program1();
  const session = await newSession(a.token, program.id, (await template(a.token, "quiz")).id, "presenter", "E2E quiz");
  const deck = await api("GET", `/decks/${session.deck_id}`, { token: a.token });
  const q1 = deck.slides.find((s: any) => s.type === "quiz_select");
  const board = deck.slides.find((s: any) => s.type === "leaderboard");
  await api("PATCH", `/slides/${q1.id}`, { token: a.token, body: { time_limit_sec: 6 } });
  const right = q1.options.find((o: any) => o.is_correct).label as string;
  const wrong = q1.options.find((o: any) => !o.is_correct).label as string;
  await api("POST", `/sessions/${session.id}/start`, { token: a.token });
  const control = (action: string, slide_id?: string) =>
    api("POST", `/sessions/${session.id}/control`, { token: a.token, body: { action, slide_id } });

  const projector = await adminPage(browser, a.session);
  await projector.page.goto(`/present/${session.id}`);
  const one = await phone(browser);
  const two = await phone(browser);
  await one.page.goto(`/p/${people[0]!.token}/s/${session.id}`);
  await two.page.goto(`/p/${people[1]!.token}/s/${session.id}`);

  await control("goto_slide", q1.id);
  await expect(one.page.getByText("Get ready")).toBeVisible(); // the phone follows the presenter's slide
  await control("start_quiz");
  await expect(one.page.getByRole("timer")).toBeVisible();
  await one.page.getByRole("button", { name: right }).click();
  await expect(one.page.getByText("Answer locked in")).toBeVisible();
  await two.page.getByRole("button", { name: wrong }).click();

  // the timer ends: the phones learn the result, with points from the server
  await expect(one.page.getByText("Correct!")).toBeVisible({ timeout: 25_000 });
  await expect(two.page.getByText("Not quite")).toBeVisible();
  const points = Number(/\+(\d+) points/.exec(await one.page.locator("body").innerText())?.[1]);
  expect(points).toBeGreaterThanOrEqual(500);
  expect(points).toBeLessThanOrEqual(1000);
  await expect(two.page.getByText("The right answer")).toBeVisible();

  // A third person answering after the time is up is refused by the server, whatever the phone does.
  // The server allows 1 second after the timer for slow networks, so let that second pass first.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const late = await fetch(`${BASE}/api/mock/sessions/${session.id}/responses`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-participant-token": people[2]!.token },
    body: JSON.stringify({
      slide_id: q1.id,
      answer: { option_ids: [q1.options.find((o: any) => o.is_correct).id] },
      client_submission_id: "e2e-late-answer",
    }),
  });
  expect((await late.json()).error.code).toBe("QUIZ_TIME_UP");

  // the projector shows the leaderboard with first name and last initial only
  await control("goto_slide", board.id);
  const [first, last] = people[0]!.name.split(" ") as [string, string];
  await expect(projector.page.getByText(`${first} ${last[0]}.`)).toBeVisible();
  expect(await projector.page.locator("body").innerText()).not.toContain(people[0]!.name);
  await expect(one.page.getByText("#1").first()).toBeVisible(); // each phone shows its own rank
  await expect(one.page.getByText(`${first} ${last[0]}.`)).toBeVisible();
  await Promise.all([one.ctx.close(), two.ctx.close(), projector.ctx.close()]);
});

test("self-paced feedback: required questions, resume where you stopped, offline answers are kept, then submit", async ({
  browser,
}) => {
  const a = await admin();
  const { program, people } = await program1();
  const session = await newSession(
    a.token,
    program.id,
    (await template(a.token, "feedback")).id,
    "audience",
    "E2E feedback",
  );
  await api("POST", `/sessions/${session.id}/start`, { token: a.token });
  const link = `/p/${people[2]!.token}/s/${session.id}`;
  const p = await phone(browser);
  await p.page.goto(link);
  await expect(p.page.getByRole("progressbar")).toBeVisible();

  // one question per screen, five in all. A required one-tap question has no Next button: the tap is the way forward
  await expect(p.page.getByRole("progressbar")).toHaveAttribute("aria-label", "1 of 5");
  await expect(p.page.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
  await answerCurrent(p.page);
  await expect(p.page.getByRole("progressbar")).toHaveAttribute("aria-label", "2 of 5");
  await expect(p.page.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
  await answerCurrent(p.page);
  await expect(p.page.getByRole("progressbar")).toHaveAttribute("aria-label", "3 of 5");

  // close the page and come back: the same slide, with the earlier answers kept
  await p.page.close();
  const back = await p.ctx.newPage();
  await back.goto(link);
  await expect(back.getByRole("progressbar")).toHaveAttribute("aria-label", "3 of 5");
  await back.getByRole("button", { name: "Back" }).click(); // an answered question offers Next again
  await expect(back.getByRole("progressbar")).toHaveAttribute("aria-label", "2 of 5");
  await back.getByRole("button", { name: "Next", exact: true }).click();
  await expect(back.getByRole("progressbar")).toHaveAttribute("aria-label", "3 of 5");
  await answerCurrent(back); // the 0 to 10 question, answered by one tap
  await expect(back.getByRole("progressbar")).toHaveAttribute("aria-label", "4 of 5");

  // network drops while choosing topics (several can be ticked, so Next is pressed): the answer is kept and sent when it returns
  await p.ctx.setOffline(true);
  await back.locator("label:has(input[type=checkbox])").first().click();
  await back.getByRole("button", { name: "Next", exact: true }).click();
  await expect(back.getByText("Not sent yet")).toBeVisible();
  await p.ctx.setOffline(false);
  await expect(back.getByText("Not sent yet")).toBeHidden({ timeout: 30_000 });
  const saved = await api("GET", `/sessions/${session.id}/participant-state`, { participant: people[2]!.token });
  expect(
    saved.my_responses.some((r: any) => Array.isArray(r.answer.option_ids) && r.answer.option_ids.length === 1),
  ).toBe(true);

  await fillAndSubmit(back);
  await expect(back.getByText("Thank you for your feedback!")).toBeVisible();
  const done = await api("GET", `/sessions/${session.id}/participant-state`, { participant: people[2]!.token });
  expect(done.completed_at).not.toBeNull();
  await p.ctx.close();
});

test("emailed feedback link: checked by the Development Team API, all answers in one request, then 'already submitted'", async ({
  browser,
}) => {
  const { feedback_links: links } = await devInfo();
  const pick = (scenario: string, nth = 0) => links.filter((l: any) => l.scenario === scenario)[nth];
  const open = async (url: string) => {
    const p = await phone(browser);
    const calls: { url: string; body: string | null }[] = [];
    p.page.on("request", (r) => r.url().includes("/api/devteam/") && calls.push({ url: r.url(), body: r.postData() }));
    await p.page.goto(url);
    return { ...p, calls };
  };

  // a good link: one validate call, the form, one save call with every answer
  const good = await open(pick("valid").url);
  await expect(good.page.getByRole("progressbar")).toBeVisible();
  expect(good.calls.filter((c) => c.url.includes("/session/validate"))).toHaveLength(1);
  await fillAndSubmit(good.page);
  await expect(good.page.getByText("Your feedback has been submitted successfully")).toBeVisible();
  const saves = good.calls.filter((c) => c.url.includes("/response/save"));
  expect(saves).toHaveLength(1);
  const sent = JSON.parse(saves[0]!.body!);
  expect(sent.responses).toHaveLength(5); // all five questions, in this one request
  for (const item of sent.responses) {
    expect(Number.isInteger(item.question_id)).toBe(true);
    expect(typeof item.answer).toBe("string");
  }
  expect(good.calls.some((c) => c.url.includes("token="))).toBe(false); // the token is never in a URL we call

  // opening it again never shows the form
  await good.page.reload();
  await expect(good.page.getByText("already submitted your feedback")).toBeVisible();
  expect(await good.page.getByRole("progressbar").count()).toBe(0);

  // the other states of the spec
  for (const [scenario, text] of [
    ["completed", /already submitted your feedback/],
    ["expired", /has expired/],
    ["revoked", /not valid/],
  ] as const) {
    const p = await open(pick(scenario).url);
    await expect(p.page.getByText(text).first()).toBeVisible();
    expect(await p.page.getByRole("progressbar").count()).toBe(0);
    await p.ctx.close();
  }
  const wrong = await open(pick("valid", 1).url.replace(/token=[^&]+/, "token=not-the-right-token"));
  await expect(wrong.page.getByText(/not valid/).first()).toBeVisible();
  const none = await open(pick("valid", 1).url.split("?")[0]!);
  await expect(none.page.getByText("This link is incomplete")).toBeVisible();
  await Promise.all([good.ctx.close(), wrong.ctx.close(), none.ctx.close()]);
});

test("reports: every answer against the right person, Excel matches the screen, names stay out of the trainer view", async ({
  browser,
}) => {
  const a = await admin();
  const { info } = await program1();
  const done = info.programs.find((p: any) => p.title.startsWith("Leadership"));
  const sessions = (await api("GET", `/programs/${done.id}/sessions`, { token: a.token })).items;
  const feedback = sessions.find((s: any) => s.title.includes("Feedback"));
  const report = await api("GET", `/sessions/${feedback.id}/report`, { token: a.token });

  const admin1 = await adminPage(browser, a.session, { width: 1440, height: 900 });
  await admin1.page.goto(`/admin/sessions/${feedback.id}/report`);
  await expect(admin1.page.getByRole("heading", { name: "Who answered what" })).toBeVisible();
  await expect(admin1.page.getByText(`${report.rows.length} of ${report.rows.length} people`)).toBeVisible();

  // the table, search and the non-responders
  const one = report.rows.find((r: any) => r.answers.length)!;
  await admin1.page.getByLabel("Search people").fill(one.participant.mobile);
  await expect(admin1.page.getByText(`1 of ${report.rows.length} people`)).toBeVisible();
  await expect(admin1.page.getByRole("cell", { name: new RegExp(one.participant.full_name) })).toBeVisible();
  await admin1.page.getByLabel("Search people").fill("");
  await admin1.page.getByRole("button", { name: "Not answered", exact: true }).click();
  await expect(admin1.page.getByText(`${report.non_responders.length} of ${report.rows.length} people`)).toBeVisible();
  await admin1.page.getByRole("button", { name: "Everyone", exact: true }).click();

  // the Excel file holds the same people, in the same order, with the same mobile numbers
  const [download] = await Promise.all([
    admin1.page.waitForEvent("download"),
    admin1.page.getByRole("button", { name: "Download Excel" }).click(),
  ]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile((await download.path())!);
  const sheet = wb.getWorksheet("Responses")!;
  expect(sheet.rowCount).toBe(report.rows.length + 1);
  expect(String(sheet.getRow(2).getCell(1).value)).toBe(report.rows[0].participant.full_name);
  expect(String(sheet.getRow(2).getCell(2).value)).toBe(report.rows[0].participant.mobile);
  expect(wb.getWorksheet("Raw responses")!.rowCount).toBe(
    report.rows.reduce((n: number, r: any) => n + r.answers.length, 1),
  );

  // trainer read-only link: combined scores only
  const trainerId = (await api("GET", `/programs/${done.id}`, { token: a.token })).trainers[0].trainer_id;
  await admin1.page.goto(`/admin/trainers/${trainerId}/report`);
  await admin1.page.getByRole("button", { name: "Create link" }).click();
  const url = await admin1.page.getByLabel(/Read-only link for/).inputValue();
  const trainer = await browser.newContext();
  const tp = await trainer.newPage();
  await tp.goto(url);
  await expect(tp.getByRole("heading", { name: "Your feedback scores" })).toBeVisible();
  const text = await tp.locator("body").innerText();
  const everyone = (await api("GET", `/programs/${done.id}/participants`, { token: a.token })).items.map(
    (p: any) => p.participant.full_name,
  );
  expect(everyone.some((n: string) => text.includes(n))).toBe(false);
  // a new link switches the old one off
  await admin1.page.getByRole("button", { name: "Make a new link" }).click();
  await expect(admin1.page.getByRole("button", { name: "Make a new link" })).toBeEnabled();
  await tp.reload();
  await expect(tp.getByText("no longer active")).toBeVisible();
  await Promise.all([admin1.ctx.close(), trainer.close()]);
});

test("projector never shows participant names while people answer", async ({ browser }) => {
  const a = await admin();
  const { program, people } = await program1();
  const session = await newSession(
    a.token,
    program.id,
    (await template(a.token, "feedback")).id,
    "presenter",
    "E2E privacy",
  );
  await api("POST", `/sessions/${session.id}/start`, { token: a.token });
  const deck = await api("GET", `/decks/${session.deck_id}`, { token: a.token });
  const open = deck.slides.find((s: any) => s.type === "open_ended");
  await api("POST", `/sessions/${session.id}/control`, {
    token: a.token,
    body: { action: "goto_slide", slide_id: open.id },
  });
  await api("POST", `/sessions/${session.id}/responses`, {
    participant: people[0]!.token,
    body: {
      slide_id: open.id,
      answer: { text: "Real examples from the shop floor" },
      client_submission_id: "e2e-privacy-0001",
    },
  });
  const projector = await adminPage(browser, a.session);
  await projector.page.goto(`/present/${session.id}`);
  await expect(projector.page.getByText("Real examples from the shop floor")).toBeVisible();
  const text = await projector.page.locator("body").innerText();
  for (const person of people) expect(text).not.toContain(person.name);
  // the presenter's laptop does list who has not answered
  await projector.page.goto(`/present/${session.id}/presenter`);
  await expect(projector.page.getByText(/Not responded yet/)).toBeVisible();
  await projector.ctx.close();
});

test("an invalid personal link shows a friendly page, and there is no page that asks for a code, mobile number and name", async ({
  browser,
}) => {
  const bad = await phone(browser);
  await bad.page.goto("/p/this-link-is-not-valid");
  await expect(bad.page.getByText(/This link does not work/i)).toBeVisible();
  // nothing to type and no way to "join with a code": the person must use their own link
  await expect(bad.page.getByRole("link", { name: /Join with a code/i })).toHaveCount(0);
  await expect(bad.page.getByRole("textbox")).toHaveCount(0);

  // an old QR code or typed address (/join) lands on a message, not a form
  await bad.page.goto("/join");
  await expect(bad.page.getByRole("heading", { name: /Please open your personal link/i })).toBeVisible();
  await expect(bad.page.getByRole("textbox")).toHaveCount(0);
  await expect(bad.page.getByRole("button", { name: /^Join/ })).toHaveCount(0);
  await bad.ctx.close();
});

test("the personal (WhatsApp) link opens the feedback questions straight away, even when a quiz is open too", async ({
  browser,
}) => {
  const a = await admin();
  const { program, people } = await program1();
  const feedback = await newSession(
    a.token,
    program.id,
    (await template(a.token, "feedback")).id,
    "audience",
    "E2E direct feedback",
  );
  const quiz = await newSession(
    a.token,
    program.id,
    (await template(a.token, "quiz")).id,
    "presenter",
    "E2E direct quiz",
  );
  await api("POST", `/sessions/${feedback.id}/start`, { token: a.token });
  await api("POST", `/sessions/${quiz.id}/start`, { token: a.token });

  // only the plain link: no session in the address, no list to choose from
  const p = await phone(browser);
  await p.page.goto(`/p/${people[4]!.token}`);
  await p.page.waitForURL(new RegExp(`/p/${people[4]!.token}/s/${feedback.id}$`));
  await expect(p.page.getByRole("progressbar")).toBeVisible();
  await expect(p.page.getByRole("progressbar")).toHaveAttribute("aria-label", "1 of 5");

  // finish the feedback, then open the link again: the quiz is what is still to do, so the link goes there
  await fillAndSubmit(p.page);
  await expect(p.page.getByText(/thank you/i).first()).toBeVisible();
  await p.page.goto(`/p/${people[4]!.token}`);
  await p.page.waitForURL(new RegExp(`/p/${people[4]!.token}/s/${quiz.id}$`));

  // once the quiz has ended too, the link shows the thank-you of the finished feedback, not a list
  await api("POST", `/sessions/${quiz.id}/end`, { token: a.token });
  await p.page.goto(`/p/${people[4]!.token}`);
  await p.page.waitForURL(new RegExp(`/p/${people[4]!.token}/s/${feedback.id}$`));
  await expect(p.page.getByText(/thank you/i).first()).toBeVisible();
  await p.ctx.close();
});
