/**
 * End-to-end test of the event features, in a real browser, against the mock backend:
 *   the Sync button (events from the MCCIA website become programs, with no company) and the main screen at an event
 *   (a counter that goes up by one per feedback, and the presenter's page).
 * Run: npm run e2e -- e2e/events.spec.ts     (see README, "Run the end-to-end test")
 */
import { expect, test } from "@playwright/test";
import { BASE, admin, adminPage, api, devInfo, fillAndSubmit, phone, reset } from "./helpers";

/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: "serial" });
test.beforeEach(async () => {
  await reset();
});

test("Sync sits in the bottom right corner and brings the website's events in as programs, with no company", async ({
  browser,
}) => {
  const a = await admin();
  const { ctx, page } = await adminPage(browser, a.session);
  await page.goto("/admin/programs");

  const sync = page.getByRole("button", { name: /^Sync/ });
  await expect(sync).toBeVisible();
  const box = (await sync.boundingBox())!;
  const view = page.viewportSize()!;
  expect(box.x + box.width).toBeGreaterThan(view.width - 40);
  expect(box.y + box.height).toBeGreaterThan(view.height - 40);

  // ONE click syncs: the button only says "Sync"; afterwards a short message says "Synced just now" (nothing else)
  const posted = () => page.waitForResponse((r) => r.url().endsWith("/events/sync") && r.request().method() === "POST");
  const first = posted();
  await sync.click();
  expect((await first).status()).toBe(200);
  await expect(page.getByText("Synced just now")).toBeVisible();
  await expect(page.getByText("Effective Communication for Managers")).toBeVisible();
  await expect(page.getByText("Export Documentation Basics")).toBeVisible();
  await expect(sync).toHaveText("Sync");
  expect(await page.getByRole("dialog", { name: "Sync events from the MCCIA website" }).count()).toBe(0);
  expect(await page.getByRole("button", { name: "Sync now" }).count()).toBe(0);
  expect(await page.getByText(/Synced:|Already up to date|new ·|unchanged/).count()).toBe(0);

  // the message goes away by itself; the button still only says "Sync"
  await expect(page.getByText("Synced just now")).toHaveCount(0, { timeout: 20_000 });
  await expect(sync).toHaveText("Sync");

  // clicking it again syncs again (and changes nothing)
  const second = posted();
  await sync.click();
  expect((await second).status()).toBe(200);
  await expect(page.getByText("Synced just now")).toBeVisible();

  // programs come from the website: no "New program" button, no company column, no company field
  expect(await page.getByRole("button", { name: "New program" }).count()).toBe(0);
  expect(await page.getByRole("columnheader", { name: "Company" }).count()).toBe(0);
  await page.getByRole("link", { name: "Effective Communication for Managers" }).click();
  await page.getByRole("button", { name: "Edit program" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit program" });
  await expect(dialog.getByText("This program comes from the MCCIA website")).toBeVisible();
  expect(await dialog.getByText("Company", { exact: false }).count()).toBe(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // the same programs, from the API's side
  const programs = (await api("GET", "/programs?page_size=100", { token: a.token })).items as any[];
  const synced = programs.filter((p) => ["3172", "3180", "3188", "3101"].includes(p.external_program_id));
  expect(synced).toHaveLength(4);
  for (const p of synced) {
    expect(p.company_id).toBeNull();
    expect(p.company).toBeNull();
  }
  await ctx.close();
});

test("the Programs table has no Sessions column, and each program's feedback template is chosen, copied and published from it", async ({
  browser,
}) => {
  const a = await admin();
  await api("POST", "/events/sync", { token: a.token });
  const { ctx, page } = await adminPage(browser, a.session);
  await page.goto("/admin/programs");
  await expect(page.getByRole("columnheader", { name: "Feedback questions" })).toBeVisible();
  expect(await page.getByRole("columnheader", { name: "Sessions" }).count()).toBe(0);

  const row = page.getByRole("row", { name: /Effective Communication for Managers/ });
  await expect(row.getByText("Not chosen yet")).toBeVisible();
  await row.getByRole("button", { name: "Choose template" }).click();
  const dialog = page.getByRole("dialog", { name: "Feedback questions" });
  await expect(dialog.getByText("Effective Communication for Managers")).toBeVisible();
  await expect(dialog.getByText("No form is on the emailed link yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Publish form" }).click();
  await expect(dialog.getByText(/Now on the emailed link: Standard CBP Trainer Feedback/)).toBeVisible();
  expect(await dialog.locator("ol > li").count()).toBe(5);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(row.getByText("Standard CBP Trainer Feedback")).toBeVisible();
  await expect(row.getByText("5 questions")).toBeVisible();

  // a separate copy for this event only, then publish it
  await row.getByRole("button", { name: "Choose or edit" }).click();
  await dialog.getByRole("button", { name: "Make a separate copy for this event" }).click();
  await expect(dialog.getByLabel("Template")).toHaveValue(/.+/);
  await expect(dialog.getByLabel("Template").locator("option:checked")).toHaveText(
    "Standard CBP Trainer Feedback - Effective Communication for Managers",
  );
  await expect(dialog.getByRole("link", { name: "Edit questions" })).toHaveAttribute("href", /\/admin\/decks\/.+/);
  await dialog.getByRole("button", { name: "Publish again" }).click();
  await expect(dialog.getByText(/Now on the emailed link: Standard CBP Trainer Feedback - Effective/)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(row.getByText("Standard CBP Trainer Feedback - Effective Communication for Managers")).toBeVisible();

  // edit the questions, press Done, and land back in this program's window with a reminder to publish
  await row.getByRole("button", { name: "Choose or edit" }).click();
  await dialog.getByRole("link", { name: "Edit questions" }).click();
  await expect(page).toHaveURL(/\/admin\/decks\/.+\?program=/);
  await page.getByLabel("Question", { exact: true }).fill("How was the session overall, in your view?");
  await expect(page.getByText("All changes saved")).toBeVisible();
  await page.getByRole("button", { name: "Done, back to Programs" }).click();
  await expect(page).toHaveURL(/\/admin\/programs/);
  await expect(dialog.getByText("This template was changed after the form was published")).toBeVisible();
  await dialog.getByRole("button", { name: "Publish again" }).click();
  await expect(dialog.getByText("This template was changed after the form was published")).toHaveCount(0);
  await expect(dialog.getByText("How was the session overall, in your view?")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page).not.toHaveURL(/feedback=/);

  // from the Templates page, Done goes back to Templates
  await page.goto("/admin/templates");
  await page.getByRole("link", { name: "Edit slides" }).first().click();
  await expect(page).toHaveURL(/\/admin\/decks\//);
  await expect(page.getByRole("button", { name: "Done", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/templates/);

  // the program's own page shows the same form
  const programs = (await api("GET", "/programs?page_size=100", { token: a.token })).items as any[];
  expect(programs.find((p) => p.external_program_id === "3172").feedback_form.question_count).toBe(5);
  await ctx.close();
});

test("the main screen counts every feedback, one by one; the presenter's page shows the same numbers", async ({
  browser,
}) => {
  const a = await admin();
  const links = (await devInfo()).feedback_links.filter((l: any) => l.scenario === "valid");
  const eventId = links[0].event_id as number;

  // the screen the room sees, and the presenter's own page
  const screen = await adminPage(browser, a.session);
  await screen.page.goto(`/present/event/${eventId}`);
  const big = screen.page.locator("main span.tabular-nums").first();
  await expect(screen.page.getByText("Feedback received")).toBeVisible();
  await expect(big).toHaveText("0");

  const presenter = await adminPage(browser, a.session, { width: 420, height: 900 });
  await presenter.page.goto(`/present/event/${eventId}/presenter`);

  // two people send their feedback from their phones; the number goes up by one each time
  for (const [i, link] of links.slice(0, 2).entries()) {
    const p = await phone(browser);
    const { pathname, search } = new URL(link.url);
    await p.page.goto(`${BASE}${pathname}${search}`); // the demo link names this PC's network address
    await fillAndSubmit(p.page);
    await expect(p.page.getByText("Your feedback has been submitted successfully")).toBeVisible();
    await expect(big).toHaveText(String(i + 1));
    await p.ctx.close();
  }
  await expect(screen.page.getByText("Thank you for sharing your feedback!")).toBeVisible();
  await expect(presenter.page.locator("main p.text-7xl")).toHaveText("2");

  // the presenter's page lists how many answered each question, and has no view buttons
  const n = ((await api("GET", `/event-feedback/${eventId}/screen`, { token: a.token })).questions as any[]).length;
  expect(n).toBeGreaterThan(0);
  await expect(presenter.page.locator("main ol > li > span.font-bold")).toHaveText(Array(n).fill("2"));
  expect(await presenter.page.getByRole("radio").count()).toBe(0);
  expect(await presenter.page.getByText("Actual feedback").count()).toBe(0);
  expect(await screen.page.getByText("Total feedback received:").count()).toBe(0);

  // starting again from zero
  await presenter.page.getByRole("button", { name: "Start the count again" }).click();
  await presenter.page
    .getByRole("dialog")
    .getByRole("button", { name: /Start again|Reset|Yes/ })
    .click();
  await expect(big).toHaveText("0");
  await Promise.all([screen.ctx.close(), presenter.ctx.close()]);
});

test("the main screen is for signed-in staff only", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/present/event/2868");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByText("Feedback received")).toHaveCount(0);
  await ctx.close();
});
