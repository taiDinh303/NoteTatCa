import { test, expect } from "@playwright/test";

// Double-click a label in the sidebar to enter bulk-select mode for that
// label. Tap notes to select them; press Done in the batch bar to apply
// the label to every selected note in a single request.
test("double-click a label, select notes, press Done to add it to all at once", async ({ page, request }) => {
  await request.post("http://127.0.0.1:5199/__fixture/reset");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill("a@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Synthetic-password-123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".note-card").first()).toBeVisible();

  // Double-click the "Work" label in the sidebar to enter select mode.
  await page
    .getByRole("navigation", { name: "Labels", exact: true })
    .getByRole("link", { name: "Work", exact: true })
    .click({ clickCount: 2 });

  // Cards are now in select mode.
  const cards = page.locator(".note-card");
  await expect(cards.first()).toHaveClass(/selectable/);

  // Pick three notes.
  await cards.nth(0).click();
  await cards.nth(1).click();
  await cards.nth(2).click();
  await expect(cards.nth(0)).toHaveClass(/selected/);

  // The batch bar shows the target label pill and running count.
  const bar = page.getByRole("region", { name: "Apply label to selected notes" });
  await expect(bar).toContainText("3 notes selected");
  await expect(bar.locator(".batch-bar-target")).toContainText("Work");

  // Press Done to apply the label in one request.
  await bar.getByRole("button", { name: "Done", exact: true }).click();

  // Success toast names the label and the notes it touched.
  const toast = page.locator('[data-sonner-toast][data-type="success"]');
  await expect(toast).toContainText(/Work added to \d+ notes/);

  // Bulk-select mode auto-exits after applying; the batch bar disappears.
  await expect(bar).toHaveCount(0);
  await expect(toast).toHaveCount(0);
});
