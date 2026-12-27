import { test, expect, type Page } from "@playwright/test";

const canvas = (page: Page) =>
  page.locator(".canvas-shell").evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { width: r.width, height: r.height };
  });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
});

test("the sidebar can be hidden and brought back, giving the canvas more room", async ({
  page,
}) => {
  const before = await canvas(page);
  await page.locator(".layout-toggle-sidebar").click();
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".layout-toggle-sidebar")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect
    .poll(async () => (await canvas(page)).width)
    .toBeGreaterThan(before.width + 150);

  await page.getByRole("button", { name: "Show sidebar (Ctrl \\)" }).click();
  await expect(page.locator(".sidebar")).toBeVisible();
  await expect(page.locator(".layout-toggle-sidebar")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // The sidebar has its own hide button next to the logo.
  await page.locator(".sidebar .sidebar-hide").click();
  await expect(page.locator(".sidebar")).toBeHidden();
});

test("the top bars fold away and come back, keeping the map name in view", async ({
  page,
}) => {
  const before = await canvas(page);
  await page.locator(".layout-toggle-top").click();
  await expect(page.locator(".global-header")).toHaveCount(0);
  await expect(page.locator(".map-heading-row")).toHaveCount(0);
  await expect(page.locator(".tabbar-title")).toHaveText("Product discovery");
  await expect
    .poll(async () => (await canvas(page)).height)
    .toBeGreaterThan(before.height + 60);

  await page
    .getByRole("button", { name: "Show top bar (Ctrl Shift \\)" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Product discovery" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(page.locator(".tabbar-title")).toHaveCount(0);
});

test("the details panel toggle sits with the others and only works for ideas", async ({
  page,
}) => {
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Select an idea to see its details" }),
  ).toBeDisabled();
  await page.locator('.react-flow__node[data-id="explore"]').click();
  await expect(page.getByText("Idea details")).toBeVisible();
  await page.getByRole("button", { name: "Hide details panel" }).click();
  await expect(page.getByText("Idea details")).toBeHidden();
  await page.getByRole("button", { name: "Show details panel" }).click();
  await expect(page.getByText("Idea details")).toBeVisible();
});

test("shortcuts and focus mode work, and the layout is remembered", async ({
  page,
}) => {
  await page.keyboard.press("Control+Backslash");
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.keyboard.press("Control+Backslash");
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.keyboard.press("Control+Shift+Backslash");
  await expect(page.locator(".global-header")).toHaveCount(0);
  await page.keyboard.press("Control+Shift+Backslash");
  await expect(page.locator(".global-header")).toBeVisible();

  // Focus mode hides every bar at once.
  await page.keyboard.press("Control+Period");
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".global-header")).toHaveCount(0);

  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".global-header")).toHaveCount(0);

  await page.keyboard.press("Control+Period");
  await expect(page.locator(".sidebar")).toBeVisible();
  await expect(page.locator(".global-header")).toBeVisible();
});

test("floating tools stay available when panels change", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  const dock = page.getByRole("toolbar", { name: "Canvas tools" });
  await dock.getByRole("button", { name: "Add idea (A)" }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await expect(page.getByText("Idea details")).toBeVisible();
  const pan = dock.getByRole("button", { name: "Pan canvas (H)" });
  await pan.click();
  await expect(pan).toHaveClass(/active/);
  await dock.getByRole("button", { name: "Select (V)" }).click();
  await page.locator(".layout-toggle-sidebar").click();
  await expect(dock).toBeVisible();
});

test("insert, restyle and reload a shape", async ({ page }) => {
  await page.getByRole("button", { name: "Add shape" }).click();
  await expect(page.locator(".shape-popover .form-grid button")).toHaveCount(12);
  await page.getByRole("button", { name: "Hexagon shape" }).click();
  await expect(page.locator(".shape-hexagon .node-outline")).toBeVisible();
  await page.getByRole("button", { name: "Speech shape" }).click();
  await page.getByRole("button", { name: "Saved locally" }).or(page.getByRole("button", { name: "Saving…" })).click();
  await page.reload();
  await expect(page.locator(".shape-speech")).toBeVisible();
});

test("start a decision tree from New map", async ({ page }) => {
  await page.locator(".new-map-button").click();
  await page.getByLabel("Map name", { exact: true }).fill("Shipping");
  await page.getByRole("button", { name: "Decision tree" }).click();
  await page.getByRole("button", { name: "Create map", exact: true }).click();
  await expect(page.locator(".shape-diamond")).toContainText("Ready to ship?");
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
});
