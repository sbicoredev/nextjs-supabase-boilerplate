import { expect, test } from "@playwright/test";

import { createUser, PASSWORD, signIn } from "./helpers/users";

test("admin pages are 404 for normal users", async ({ page }) => {
  await signIn(page, await createUser("plain"));
  await page.goto("/dashboard/users");
  await expect(page.getByText("404")).toBeVisible();
});

test("a ban ends the user's session at once", async ({ page, browser }) => {
  const victim = await createUser("victim");
  const second = await browser.newContext();
  const other = await second.newPage();
  await signIn(other, victim);

  await signIn(page, await createUser("boss", "admin"));
  await page.goto(`/dashboard/users?q=${encodeURIComponent(victim)}`);
  await expect(page.getByRole("cell", { name: victim })).toBeVisible();

  await page.getByRole("button", { name: "Ban", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Ban", exact: true })
    .click();
  await expect(page.getByText("User banned.")).toBeVisible();
  await expect(page.locator("tbody").getByText("Banned")).toBeVisible();

  await other.reload();
  await expect(other).toHaveURL(/\/signin/u);
  await other.locator('input[name="email"]').fill(victim);
  await other.locator('input[name="password"]').fill(PASSWORD);
  await other.locator('button[type="submit"]').click();
  await expect(
    other.getByText("This account has been suspended.")
  ).toBeVisible();
  await second.close();
});
