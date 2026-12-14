/**
 * End-to-end test of the eye button on password boxes (sign-in page and Settings → Add user), in a real browser.
 * Run: npm run e2e -- e2e/password.spec.ts     (see README, "Run the end-to-end test")
 */
import { expect, test } from "@playwright/test";
import { ADMIN, admin, adminPage, reset } from "./helpers";

test.beforeEach(async () => {
  await reset();
});

test("the sign-in password can be shown and hidden, and signing in still works", async ({ page }) => {
  await page.goto("/admin/login");
  const box = page.getByRole("textbox", { name: "Password" });
  await box.fill(ADMIN.password);
  await expect(box).toHaveAttribute("type", "password");

  await page.getByRole("button", { name: "Show password" }).click();
  await expect(box).toHaveAttribute("type", "text");
  await expect(box).toHaveValue(ADMIN.password);

  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(box).toHaveAttribute("type", "password");

  await page.getByLabel("Email").fill(ADMIN.email);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/?$/);
});

test("Settings → Add user has the same eye button", async ({ browser }) => {
  const a = await admin();
  const { ctx, page } = await adminPage(browser, a.session);
  await page.goto("/admin/team");
  await page.getByRole("button", { name: "Add user" }).first().click();

  const dialog = page.getByRole("dialog");
  const box = dialog.getByRole("textbox", { name: "Password" });
  await box.fill("a-long-enough-password");
  await expect(box).toHaveAttribute("type", "password");
  await dialog.getByRole("button", { name: "Show password" }).click();
  await expect(box).toHaveAttribute("type", "text");
  await dialog.getByRole("button", { name: "Hide password" }).click();
  await expect(box).toHaveAttribute("type", "password");
  await ctx.close();
});
