import { test, expect, type Page } from "@playwright/test";

// Double-click a label in the sidebar to enter bulk-select mode for that
// label. Notes that already carry the label show a muted check; the
// top-right guidance banner surfaces the label + Add/Remove direction, and
// the batch bar's Done button applies in one request. The seeded fixture has
// 6 notes, of which only "Project notes" carries the "Work" label.

async function signIn(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill("a@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Synthetic-password-123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".note-card").first()).toBeVisible();
}

function workLink(page: Page) {
  return page
    .getByRole("navigation", { name: "Labels", exact: true })
    .getByRole("link", { name: "Work", exact: true });
}

test("double-click a label, select notes, press Done to add it to all", async ({ page, request }) => {
  await request.post("http://127.0.0.1:5199/__fixture/reset");
  await signIn(page);

  // Double-click the "Work" label to enter select mode.
  await workLink(page).click({ clickCount: 2 });
  const cards = page.locator(".note-card");
  await expect(cards.first()).toHaveClass(/selectable/);

  // Exactly one seeded note ("Project notes") already has the Work label, so
  // one unselected card shows the muted "already has this label" check.
  const alreadyLabeled = cards.locator(
    ".note-card-select-box.already-labeled:not(.selected)",
  );
  await expect(alreadyLabeled.first()).toHaveClass(/has-check/);
  await expect(cards.locator(".note-card-select-box.already-labeled")).toHaveCount(1);

  // The top-right guidance banner names the label and defaults to "Add".
  const guidance = page.locator(".batch-guidance");
  await expect(guidance).toContainText("Work");
  await expect(guidance.getByText("Add", { exact: true })).toBeVisible();
  await expect(guidance).toContainText("Tap notes, then choose Add or Remove and press Done.");

  // Pick three notes and apply the label in Add mode.
  await cards.nth(0).click();
  await cards.nth(1).click();
  await cards.nth(2).click();
  const bar = page.getByRole("region", { name: "Apply label to selected notes" });
  await expect(bar).toContainText("3 notes selected");
  await bar.getByRole("button", { name: "Done", exact: true }).click();

  const toast = page.locator('[data-sonner-toast][data-type="success"]');
  await expect(toast).toContainText(/Work added to \d+ notes/);
  await expect(bar).toHaveCount(0);
  await expect(toast).toHaveCount(0);
});

test("switch to Remove to strip the label from the notes that have it", async ({ page, request }) => {
  await request.post("http://127.0.0.1:5199/__fixture/reset");
  await signIn(page);

  await workLink(page).click({ clickCount: 2 });
  const cards = page.locator(".note-card");

  // Select the single note that already carries "Work" ("Project notes"), the
  // only fixture note tagged with it.
  const workCard = cards.filter({ hasText: "Project notes" });
  await expect(workCard).toHaveCount(1);
  await workCard.first().click();
  await expect(workCard.first()).toHaveClass(/selected/);
  const bar = page.getByRole("region", { name: "Apply label to selected notes" });
  await expect(bar).toContainText("1 notes selected");

  // Flip the direction to Remove; the guidance banner follows.
  const guidance = page.locator(".batch-guidance");
  await bar.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(guidance.getByText("Remove", { exact: true })).toBeVisible();

  // Done now removes the label in one request.
  await bar.getByRole("button", { name: "Done", exact: true }).click();
  const toast = page.locator('[data-sonner-toast][data-type="success"]');
  await expect(toast).toContainText(/Work removed from \d+ notes/);
  await expect(bar).toHaveCount(0);
  await expect(toast).toHaveCount(0);
});
