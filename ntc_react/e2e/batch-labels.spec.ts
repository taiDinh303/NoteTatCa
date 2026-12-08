import { test, expect } from "@playwright/test";

// Bulk-label selection now lives in the sidebar: a Select toggle sits next to
// "YOUR LABELS", cards toggle their membership, and clicking a label applies
// it to every selected note in one request. The seeded workspace has 6 notes
// across 3 labels, so "add a label to several notes" is a real flow we can
// exercise end to end.
test("select several notes in the sidebar and add one label to all of them at once", async ({ page, request }) => {
  await request.post("http://127.0.0.1:5199/__fixture/reset");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill("a@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Synthetic-password-123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".note-card").first()).toBeVisible();

  // Enter bulk-select mode from the Select toggle beside "YOUR LABELS".
  await page.getByRole("button", { name: "Select", exact: true }).click();
  const cards = page.locator(".note-card");
  await expect(cards.first()).toHaveClass(/selectable/);

  // Pick three notes.
  await cards.nth(0).click();
  await cards.nth(1).click();
  await cards.nth(2).click();
  await expect(cards.nth(0)).toHaveClass(/selected/);

  // The sticky bar reports the running count.
  const bar = page.getByRole("region", { name: "Apply label to selected notes" });
  await expect(bar.getByText("3 notes selected", { exact: true })).toBeVisible();

  // Clicking a label in the sidebar applies it to the whole selection.
  await page.getByRole("navigation", { name: "Labels", exact: true })
    .getByRole("link", { name: "Work", exact: true })
    .click();

  // Success toast names the label and the notes it touched.
  const toast = page.locator('[data-sonner-toast][data-type="success"]');
  await expect(toast).toContainText(/Work added to \d+ notes/);

  // Bulk-select mode auto-exits after applying; the toggle reverts to off.
  await expect(page.getByRole("button", { name: "Select", exact: true })).toBeVisible();
  await expect(bar).toHaveCount(0);
  await expect(toast).toHaveCount(0);
});
