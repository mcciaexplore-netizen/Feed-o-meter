/** Shared helpers for the end-to-end tests. Setup goes through the mock API; what people SEE is checked in the browser. */
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

export const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const MOCK = `${BASE}/api/mock`;

export const ADMIN = { email: "admin@mccia.test", password: "pulse-admin-1" };

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function api(
  method: string,
  path: string,
  opts: { token?: string; participant?: string; body?: unknown } = {},
): Promise<any> {
  const res = await fetch(`${MOCK}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.participant ? { "x-participant-token": opts.participant } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

/** Fresh seed data: every test link is unused again. */
export async function reset() {
  await fetch(`${MOCK}/_dev/reset`, { method: "POST" });
}

export async function admin() {
  const login = await api("POST", "/auth/login", { body: ADMIN });
  return {
    token: login.token as string,
    session: JSON.stringify({ token: login.token, expires_at: login.expires_at }),
  };
}

export async function devInfo() {
  return (await (await fetch(`${MOCK}/_dev/info`)).json()) as any;
}

/** The seeded upcoming program with its sample participants (name, mobile, personal link token). */
export async function program1() {
  const info = await devInfo();
  const program = info.programs.find((p: any) => p.title === "Effective Communication");
  const people = program.sample_links.map((l: any) => ({
    name: l.name as string,
    mobile: l.mobile as string,
    token: (l.url as string).split("/p/")[1] as string,
  }));
  return { info, program, people };
}

export async function template(token: string, category: "feedback" | "quiz") {
  const decks = (await api("GET", "/decks?template=true", { token })).items as any[];
  return decks.find((d) => d.is_template && d.template_category === category);
}

export async function newSession(
  token: string,
  programId: string,
  templateId: string,
  pace: "presenter" | "audience",
  title: string,
) {
  return api("POST", `/programs/${programId}/sessions`, {
    token,
    body: { title, template_deck_id: templateId, pace_mode: pace, allow_walkins: false, results_hidden: false },
  });
}

/** A phone: narrow screen, touch. */
export async function phone(browser: Browser): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  return { ctx, page: await ctx.newPage() };
}

/** The projector or any admin screen: signed in as the admin. */
export async function adminPage(browser: Browser, session: string, size = { width: 1280, height: 720 }) {
  const ctx = await browser.newContext({ viewport: size, acceptDownloads: true });
  await ctx.addInitScript((s) => window.localStorage.setItem("pulse.admin.session", s), session);
  return { ctx, page: await ctx.newPage() };
}

/** Fill in whatever question is on screen with a valid answer (ratings, a choice, a word). */
export async function answerCurrent(page: Page) {
  if (await page.locator("input[type=radio]").count()) {
    for (const l of await page.locator("label").filter({ hasText: /^4$/ }).all()) await l.click().catch(() => {});
    const nine = page.locator("label").filter({ hasText: /^9$/ });
    if (await nine.count()) await nine.first().click();
  } else if (await page.locator("input[type=checkbox]").count()) {
    await page.locator("label:has(input[type=checkbox])").first().click();
  } else if (await page.getByRole("textbox").count()) {
    await page.getByRole("textbox").first().fill("Excellent");
  }
}

/**
 * Walk through a one-question-per-screen form and press Submit on the last screen. A question answered with one tap
 * moves on by itself; the others (typed, several choices) are followed by Next.
 */
export async function fillAndSubmit(page: Page, { submit = true } = {}) {
  const bar = page.getByRole("progressbar");
  for (let i = 0; i < 14; i++) {
    const before = (await bar.getAttribute("aria-label")) ?? "";
    const oneTap = (await page.locator("input[type=radio]").count()) > 0;
    await answerCurrent(page);
    const finish = page.getByRole("button", { name: "Submit feedback" });
    if (await finish.count()) {
      if (submit) await finish.click();
      return;
    }
    if (oneTap) {
      const moved = await expect(bar)
        .not.toHaveAttribute("aria-label", before, { timeout: 2500 })
        .then(
          () => true,
          () => false,
        );
      if (moved) continue;
    }
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.waitForTimeout(250);
  }
}
