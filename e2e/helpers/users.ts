import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { Client } from "pg";

config({ quiet: true });

export const PASSWORD = "E2eTestPassword123";

export const uniqueEmail = (tag: string) =>
  `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

/** Creates a confirmed user directly, so tests can skip the sign-up screens. */
export async function createUser(tag: string, role: "admin" | "user" = "user") {
  const email = uniqueEmail(tag);
  const supabase = createClient(
    process.env.SUPABASE_URL ?? "",
    process.env.SUPABASE_SECRET_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { error } = await supabase.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { name: `E2E ${tag}` },
  });
  if (error) {
    throw error;
  }
  if (role === "admin") {
    const db = new Client({ connectionString: process.env.DIRECT_URL });
    await db.connect();
    await db.query("update app.profiles set role = 'admin' where email = $1", [
      email,
    ]);
    await db.end();
  }
  return email;
}

/**
 * Opens a page and waits for React to hydrate. Text typed before that is thrown
 * away when the form's state takes over.
 */
export async function open(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await open(page, "/signin");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL("/dashboard");
}
