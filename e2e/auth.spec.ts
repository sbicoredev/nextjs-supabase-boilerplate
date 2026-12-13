import { expect, test } from "@playwright/test";

import { getLatestOtpFor, SUBJECT } from "./helpers/mailpit";
import { open, PASSWORD, signIn, uniqueEmail } from "./helpers/users";

test("sign up, verify, sign out, reset the password and sign in again", async ({
  page,
  context,
}) => {
  const email = uniqueEmail("auth");
  const newPassword = `${PASSWORD}-updated`;

  await test.step("sign up", async () => {
    await open(page, "/signup");
    await page.locator('input[name="name"]').fill("E2E Test User");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('input[name="confirmPassword"]').fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL("/verify-email");
    await page.waitForLoadState("networkidle");
  });

  await test.step("verify the emailed code", async () => {
    await page
      .locator('[data-slot="input-otp"]')
      .fill(await getLatestOtpFor(email, SUBJECT.signUp));
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL("/dashboard");
  });

  await test.step("session cookies are hidden from page scripts", async () => {
    const cookies = await context.cookies();
    const auth = cookies.filter((c) => c.name.startsWith("sb-"));
    expect(auth.length).toBeGreaterThan(0);
    expect(auth.every((c) => c.httpOnly && c.sameSite === "Lax")).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");
  });

  await test.step("sign out", async () => {
    await page.goto("/");
    await page
      .locator('header button[data-slot="dropdown-menu-trigger"]')
      .click();
    await page
      .locator('[data-slot="dropdown-menu-content"]')
      .getByText("Log out")
      .click();
    await expect(
      page.locator('header a[href="/signin"]').getByText("Get Started")
    ).toBeVisible();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/signin\?/u);
  });

  await test.step("reset the password", async () => {
    await open(page, "/forgot-password");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL("/reset-password");
    await page.waitForLoadState("networkidle");

    await page
      .locator('[data-slot="input-otp"]')
      .fill(await getLatestOtpFor(email, SUBJECT.reset));
    await page.locator('input[name="password"]').fill(newPassword);
    await page.locator('input[name="confirmPassword"]').fill(newPassword);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL("/signin");
  });

  await test.step("the old password no longer works", async () => {
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
    await signIn(page, email, newPassword);
  });
});
