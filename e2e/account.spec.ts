import { expect, test } from "@playwright/test";

import { getLatestOtpFor, SUBJECT } from "./helpers/mailpit";
import {
  createUser,
  open,
  PASSWORD,
  signIn,
  uniqueEmail,
} from "./helpers/users";

// A 1x1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXqgAAAABJRU5ErkJggg==",
  "base64"
);

test("profile, private avatar and notifications", async ({ page, browser }) => {
  const email = await createUser("profile");
  await signIn(page, email);

  await test.step("welcome notification is there", async () => {
    await page.goto("/dashboard/notifications");
    await expect(page.getByText("Welcome!").first()).toBeVisible();
  });

  await test.step("rename and upload an avatar", async () => {
    await open(page, "/dashboard/settings/account");
    await page.locator('input[name="name"]').fill("Renamed User");
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await expect(page.getByText("Profile updated.")).toBeVisible();

    await page.locator("#avatar").setInputFiles({
      name: "me.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    await expect(page.getByText("Profile picture updated.")).toBeVisible();
  });

  await test.step("the avatar is private to its owner", async () => {
    const response = await page.request.get("/api/session");
    const { user } = await response.json();
    expect(user.name).toBe("Renamed User");
    expect(user.image).toContain(`/api/avatars/${user.id}/`);
    expect((await page.request.get(user.image)).status()).toBe(200);

    const anonymous = await browser.newContext();
    expect((await anonymous.request.get(user.image)).status()).toBe(404);
    const other = await anonymous.newPage();
    await signIn(other, await createUser("stranger"));
    expect((await other.request.get(user.image)).status()).toBe(404);
    await anonymous.close();
  });

  await test.step("a script renamed to .png is rejected", async () => {
    await page.locator("#avatar").setInputFiles({
      name: "x.png",
      mimeType: "image/png",
      buffer: Buffer.from("<svg onload=alert(1)>"),
    });
    await expect(
      page.getByText("Choose a PNG, JPEG or WebP image.")
    ).toBeVisible();
  });
});

test("changing the password signs out other devices", async ({
  page,
  browser,
}) => {
  const email = await createUser("password");
  await signIn(page, email);
  const second = await browser.newContext();
  const other = await second.newPage();
  await signIn(other, email);

  await test.step("both sessions are listed", async () => {
    await open(page, "/dashboard/settings/security");
    await expect(page.getByText("This Device")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Revoke", exact: true })
    ).toHaveCount(1);
  });

  const change = async (current: string) => {
    await page.locator('input[name="currentPassword"]').fill(current);
    await page.locator('input[name="newPassword"]').fill("BrandNewPassword1");
    await page
      .locator('input[name="confirmPassword"]')
      .fill("BrandNewPassword1");
    await page.locator('form button[type="submit"]').click();
  };

  await test.step("a wrong current password is refused", async () => {
    await change("WrongPassword1");
    await expect(
      page.getByText("Your current password is incorrect.")
    ).toBeVisible();
    await other.reload();
    await expect(other).toHaveURL("/dashboard");
  });

  await test.step("the right one works and ends the other session", async () => {
    await change(PASSWORD);
    await expect(page.getByText("Password updated.")).toBeVisible();
    await other.reload();
    await expect(other).toHaveURL(/\/signin/u);
    await page.reload();
    await expect(page).toHaveURL("/dashboard/settings/security");
  });
  await second.close();
});

test("revoking one session takes effect immediately", async ({
  page,
  browser,
}) => {
  const email = await createUser("revoke");
  const second = await browser.newContext();
  const other = await second.newPage();
  await signIn(other, email);
  await signIn(page, email);

  await open(page, "/dashboard/settings/security");
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(page.getByText("Session terminated.")).toBeVisible();

  await other.goto("/dashboard");
  await expect(other).toHaveURL(/\/signin/u);
  await second.close();
});

test("email change needs codes from both addresses", async ({ page }) => {
  const email = await createUser("email");
  const next = uniqueEmail("changed");
  await signIn(page, email);
  await open(page, "/dashboard/settings/account");

  await page.locator("#new-email").fill(next);
  await page.getByRole("button", { name: "Update email" }).click();

  await page
    .locator("#email-code")
    .fill(await getLatestOtpFor(email, SUBJECT.emailChange));
  await page.getByRole("button", { name: "Confirm code" }).click();
  await expect(page.getByText("Step 2 of 2")).toBeVisible();

  const response = await page.request.get("/api/session");
  expect((await response.json()).user.email).toBe(email);

  await page
    .locator("#email-code")
    .fill(await getLatestOtpFor(next, SUBJECT.emailChange));
  await page.getByRole("button", { name: "Confirm code" }).click();
  await expect(page.getByText("Email address updated.")).toBeVisible();
  await expect(page.locator("#current-email")).toHaveValue(next);
});

test("deleting the account needs the password", async ({ page }) => {
  const email = await createUser("delete");
  await signIn(page, email);
  await open(page, "/dashboard/settings/account");

  await page.getByRole("button", { name: /delete account/iu }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="password"]').fill(PASSWORD);
  await dialog.locator('button[type="submit"]').click();
  await expect(page).toHaveURL("/signin");

  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
});
