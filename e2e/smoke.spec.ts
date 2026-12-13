import { expect, test } from "@playwright/test";

/**
 * Fast checks that need only the app and the database (no mail): they cover
 * routing, the auth gate and the security headers that are easy to break
 * with a config change.
 */

test("health endpoint reports ok", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ status: "ok" });
});

test("anonymous users are redirected from the dashboard to sign-in", async ({
  page,
}) => {
  await page.goto("/dashboard/settings/account?tab=1&x=2");
  await expect(page).toHaveURL(/\/signin\?/u);
  // The original URL, query string included, survives as ONE parameter.
  const callback = new URL(page.url()).searchParams.get("callback-url");
  expect(callback).toBe("/dashboard/settings/account?tab=1&x=2");
});

test("admin pages are not reachable anonymously", async ({ page }) => {
  await page.goto("/dashboard/users");
  await expect(page).toHaveURL(/\/signin\?/u);
});

test("unknown routes render the custom 404", async ({ page }) => {
  const response = await page.goto("/definitely-not-a-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("404")).toBeVisible();
  // A browser silently repairs a document that lacks <html>/<body>, so also
  // check the server really sent them (`lang` is only there if it did).
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("responses carry the security headers", async ({ request }) => {
  const response = await request.get("/signin");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'"
  );
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  // Uploaded pictures get a stricter policy than pages do. The headers are the
  // same whether or not the object exists, so no session is needed.
  const id = "00000000-0000-0000-0000-000000000000";
  const avatar = await request.get(`/api/avatars/${id}/${id}.png`);
  expect(avatar.headers()["content-security-policy"]).toBe(
    "default-src 'none'; sandbox"
  );
  // The proxy must not echo request headers (e.g. Cookie) back.
  const echoed = await request.get("/signin", {
    headers: { cookie: "probe=secret-value" },
  });
  expect(echoed.headers().cookie).toBeUndefined();
});

test("sitemap lists only routes that exist", async ({ request, page }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((m) => m[1]);
  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) {
    const response = await page.request.get(url as string);
    expect(response.status(), `${url} should not 404`).toBeLessThan(400);
  }
});

test("robots.txt hides the dashboard and API", async ({ request }) => {
  const text = await (await request.get("/robots.txt")).text();
  expect(text).toContain("Disallow: /dashboard");
  expect(text).toContain("Disallow: /api/");
});
