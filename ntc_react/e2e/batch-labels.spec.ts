import { test, expect, type Page } from "@playwright/test";

// Double-click a label in the sidebar to enter select mode for that label.
// Cards that already carry the label show a ticked checkbox; tapping a card
// immediately adds or removes the label on that one note (optimistic + one
// request, no batch bar / Done button). A single hint line sits bottom-right.
// The seeded fixture has 6 notes; only "Project notes" carries "Work".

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

test("double-click a label to toggle it on/off each note immediately", async ({ page, request }) => {
  await request.post("http://127.0.0.1:5199/__fixture/reset");
  await signIn(page);

  // Enter select mode for the "Work" label.
  await workLink(page).click({ clickCount: 2 });
  const cards = page.locator(".note-card");
  await expect(cards.first()).toHaveClass(/selectable/);

  // "Project notes" already carries Work → its box is pre-ticked.
  const workCard = cards.filter({ hasText: "Project notes" });
  await expect(workCard).toHaveCount(1);
  await expect(workCard.first()).toHaveClass(/selected/);
  await expect(workCard.locator(".note-card-select-box")).toHaveClass(/has-check/);

  // A single hint line sits bottom-right and names the label.
  const hint = page.locator(".batch-hint");
  await expect(hint).toContainText("Work");

  // Tap a note without Work → it gains Work immediately (box ticks on).
  const plainCard = cards.filter({ hasText: "Little things, lately" });
  await plainCard.first().click();
  await expect(plainCard.first()).toHaveClass(/selected/);
  await expect(plainCard.locator(".note-card-select-box")).toHaveClass(/has-check/);

  // Tap it again → Work is removed (box unticks).
  await plainCard.first().click();
  await expect(plainCard.first()).not.toHaveClass(/selected/);
  await expect(plainCard.locator(".note-card-select-box")).not.toHaveClass(/has-check/);

  // Tap the Work note → its Work is removed too.
  await workCard.first().click();
  await expect(workCard.first()).not.toHaveClass(/selected/);
});
