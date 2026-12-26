import { expect, test } from "@playwright/test";

test("landing page loads responsively without horizontal overflow", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Your Next Journey, Planned by Intelligence/i })).toBeVisible();
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(hasOverflow).toBe(false);
});

test("protected dashboard and API endpoints enforce authentication", async ({ page, request }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);

  const resTrips = await request.get("/api/trips");
  expect(resTrips.status()).toBe(401);

  const resExport = await request.get("/api/user/export");
  expect(resExport.status()).toBe(401);

  const resHealth = await request.get("/api/health");
  expect(resHealth.status()).toBe(200);
  const body = await resHealth.json();
  expect(body.ok).toBe(true);
  // Ensure no secret values ever appear in health endpoint
  expect(JSON.stringify(body)).not.toMatch(/gsk_|mongodb\+srv|BEGIN PRIVATE/);
});
