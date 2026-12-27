import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await page.waitForTimeout(700);
});

test("opens a complete workspace without runtime errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await expect(
    page.getByRole("heading", { name: "Product discovery", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".inspector")).toHaveCount(0);
  await expect(page.locator(".react-flow__edge")).toHaveCount(12);
  await expect(page.locator(".save-status, .profile-avatar")).toHaveCount(0);
  await page.screenshot({ path: "test-results/desktop.png" });
  expect(errors).toEqual([]);
});

test("edits, styles, duplicates, and saves ideas with undo and redo", async ({
  page,
}) => {
  await page.locator('.react-flow__node[data-id="understand"]').click();
  await page.locator("#idea-title").fill("Listen to our people");
  await page
    .locator("#idea-notes")
    .fill("Interview five people and look for patterns.");
  await page.getByRole("button", { name: "Sky blue", exact: true }).click();
  await expect(
    page.locator('.react-flow__node[data-id="understand"]'),
  ).toContainText("Listen to our people");
  await page
    .locator(".inspector-footer")
    .getByRole("button", { name: "Duplicate", exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await page
    .getByRole("button", { name: "Undo (Ctrl Z)", exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await page
    .getByRole("button", { name: "Redo (Ctrl Shift Z)", exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await expect(
    page.locator('.react-flow__node[data-id="understand"]'),
  ).toContainText("Listen to our people");
});

test("navigates nested maps and edits from the outline", async ({ page }) => {
  await page.locator('.react-flow__node[data-id="understand"]').click();
  await page.getByRole("button", { name: "Open nested map" }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(
    page.getByRole("heading", { name: "User research", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Go up one level" }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await page.getByRole("button", { name: "Outline", exact: true }).click();
  await expect(page.locator(".outline-row")).toHaveCount(13);
  await page
    .locator(".outline-name")
    .filter({ hasText: "User interviews" })
    .click();
  await page.locator("#idea-title").fill("Conversations that matter");
  await expect(page.locator(".outline-row")).toContainText([
    "Product discovery",
    "User research",
    "Conversations that matter",
    "Solutions",
    "Validation",
  ]);
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(
    page.locator('.react-flow__node[data-id="understand-0"]'),
  ).toContainText("Conversations that matter");
});

test("creates a new map, browses the library, and uses templates", async ({
  page,
}) => {
  await page.locator(".new-map-button").click();
  await page
    .getByLabel("Map name", { exact: true })
    .fill("A curious new project");
  await page.getByRole("button", { name: "Research", exact: true }).click();
  await page.getByRole("button", { name: "Create map", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("A curious new project");
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page
    .getByRole("button", { name: "Favorite this map", exact: true })
    .click();
  await page
    .locator(".main-nav")
    .getByRole("button", { name: "Favorites", exact: true })
    .click();
  await expect(page.locator(".library-project")).toHaveCount(2);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page
    .getByRole("button", { name: "Templates", exact: true })
    .click();
  await page
    .locator(".template-option")
    .filter({ hasText: "Reading notes" })
    .click();
  await expect(page.locator("h1")).toHaveText("Reading notes");
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
});

test("searches, runs keyboard commands, and connects ideas", async ({
  page,
}) => {
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(200);
  await expect(
    page.getByRole("textbox", { name: "Search ideas and commands" }),
  ).toBeFocused();
  await page
    .getByRole("textbox", { name: "Search ideas and commands" })
    .fill("sticky note");
  await page
    .getByRole("textbox", { name: "Search ideas and commands" })
    .press("Enter");
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await page.locator("#idea-title").fill("Remember to stay curious");
  await page.locator("#idea-title").press("Tab");
  await page
    .getByRole("button", { name: "Close details", exact: true })
    .click();
  await page.keyboard.press("Control+f");
  await page.locator(".find-panel input").fill("stay curious");
  await expect(page.locator(".find-panel")).toContainText("1 found");
  await expect(page.locator(".idea-node.is-dimmed")).toHaveCount(13);
  await page.getByRole("button", { name: "Close search", exact: true }).click();
  await page
    .getByRole("button", { name: "Connect ideas (C)", exact: true })
    .click();
  await page.locator('.react-flow__node[data-id="understand-0"]').click();
  await page.locator('.react-flow__node[data-id="understand-1"]').click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(13);
});

test("exports complete documents and imports Markdown and Rust maps", async ({
  page,
}) => {
  await page.locator(".header-export").click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export map", exact: true }).click();
  const download = await downloading;
  const exported = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(exported.graph.nodes).toHaveLength(13);
  expect(exported.graph.nodes[1].data.children.nodes).toHaveLength(4);
  await page
    .locator('input[type="file"][accept=".json,.md,.markdown"]')
    .setInputFiles({
      name: "Field notes.md",
      mimeType: "text/markdown",
      buffer: Buffer.from(
        "# Field notes\nObservations matter.\n## First insight\nA small detail.\n## Second insight\nAnother connection.",
      ),
    });
  await expect(page.locator("h1")).toHaveText("Field notes");
  await expect(page.locator(".react-flow__node")).toHaveCount(3);
  await expect(page.locator(".react-flow__edge")).toHaveCount(2);
  const original = {
    name: "Original Rust map",
    nodes: [
      {
        id: "a",
        title: "The original idea",
        x: 0,
        y: 0,
        color: [47, 111, 237],
        theme: "Minimal",
        tags: "rust, legacy",
      },
      { id: "b", title: "A new beginning", x: 350, y: 120 },
    ],
    edges: [{ id: "ab", from: "a", to: "b", label: "supports", dir: "Fwd" }],
  };
  await page
    .locator('input[type="file"][accept=".json,.md,.markdown"]')
    .setInputFiles({
      name: "original.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(original)),
    });
  await expect(page.locator("h1")).toHaveText("Original Rust map");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
});

test("changes themes, stores a backup, and restores a map", async ({
  page,
}) => {
  await page
    .locator(".sidebar-bottom")
    .getByRole("button", { name: "Settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator(".app")).toHaveClass(/theme-dark/);
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.getByRole("button", { name: "Storage", exact: true }).click();
  await page
    .getByRole("button", { name: "Back up this map", exact: true })
    .click();
  await expect(page.locator(".backup-item")).toHaveCount(1);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.locator('.react-flow__node[data-id="understand"]').click();
  await page.locator("#idea-title").fill("Changed after backup");
  await page
    .locator(".sidebar-bottom")
    .getByRole("button", { name: "Settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Storage", exact: true }).click();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(
    page.locator('.react-flow__node[data-id="understand"]'),
  ).toContainText("User research");
});

test("shares a snapshot that opens independently", async ({
  page,
  browser,
}) => {
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const link = await page
    .getByRole("textbox", { name: "Shareable snapshot link" })
    .inputValue();
  expect(link).toContain("#map=");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Copied!", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  const context = await browser.newContext();
  const recipient = await context.newPage();
  await recipient.goto(link);
  await expect(recipient.locator("h1")).toHaveText(
    "Product discovery (shared)",
  );
  await expect(recipient.locator(".react-flow__node")).toHaveCount(13);
  await context.close();
});

test("works on a phone without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Fit to view (F)", exact: true })
    .click();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await expect(page.locator(".sidebar.mobile-open")).toBeVisible();
  await page.locator(".new-map-button").click();
  await page
    .getByLabel("Map name", { exact: true })
    .fill("A pocket-sized thought");
  await page.getByRole("button", { name: "Create map", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("A pocket-sized thought");
  await expect(page.locator(".sidebar.mobile-open")).toHaveCount(0);
  await page.screenshot({ path: "test-results/mobile.png" });
});

test("drags nodes, connects handles, and remembers the viewport", async ({
  page,
}) => {
  const node = page.locator('.react-flow__node[data-id="understand"]');
  const start = await node.boundingBox();
  expect(start).not.toBeNull();
  await page.mouse.move(start!.x + 55, start!.y + 52);
  await page.mouse.down();
  await page.mouse.move(start!.x + 110, start!.y + 80, { steps: 12 });
  await page.mouse.up();
  const moved = await node.boundingBox();
  expect(moved!.x).toBeGreaterThan(start!.x + 40);
  await page
    .getByRole("button", { name: "Undo (Ctrl Z)", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Fit to view (F)", exact: true })
    .click();
  await page.waitForTimeout(600);
  await page.locator('.react-flow__node[data-id="understand-0"]').hover();
  const source = await page
    .locator('.react-flow__node[data-id="understand-0"] [data-handleid="right"]')
    .boundingBox();
  const target = await page
    .locator('.react-flow__node[data-id="meaningful"] [data-handleid="left"]')
    .boundingBox();
  await page.mouse.move(
    source!.x + source!.width / 2,
    source!.y + source!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    target!.x + target!.width / 2,
    target!.y + target!.height / 2,
    { steps: 18 },
  );
  await page.mouse.up();
  await expect(page.locator(".react-flow__edge")).toHaveCount(13);
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.waitForTimeout(1100);
  const zoom = await page.locator(".zoom-label").textContent();
  await page.reload();
  await page.waitForTimeout(800);
  await expect(page.locator(".zoom-label")).toHaveText(zoom!);
});

test("attaches and previews an image that survives a reload", async ({
  page,
}) => {
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jU1EAAAAASUVORK5CYII=",
    "base64",
  );
  await page.locator('.react-flow__node[data-id="understand"]').click();
  await page.locator('.attachments-section input[type="file"]').setInputFiles({
    name: "A little inspiration.png",
    mimeType: "image/png",
    buffer: pixel,
  });
  await expect(page.locator(".attachment-row")).toHaveCount(1);
  await page.locator(".attachment-open").click();
  await expect(
    page.getByRole("dialog", { name: "A little inspiration.png" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Zoom image in", exact: true })
    .click();
  await expect(page.locator(".image-viewer-controls")).toContainText("125%");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.waitForTimeout(900);
  await page.reload();
  await page.locator('.react-flow__node[data-id="understand"]').click();
  await expect(page.locator(".attachment-row")).toHaveCount(1);
  await expect(page.locator(".attachment-row")).toContainText(
    "A little inspiration.png",
  );
});

test("node action menus and semantic connection editing work", async ({
  page,
}) => {
  await page
    .getByRole("button", {
      name: "Options for User research",
      exact: true,
    })
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page
    .getByRole("menuitem", { name: "Duplicate Ctrl D", exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await page
    .getByRole("button", { name: "Undo (Ctrl Z)", exact: true })
    .click();
  await page.locator(".react-flow__edge").first().locator(".react-flow__edge-interaction")
    .click();
  await expect(
    page.getByRole("heading", { name: "Connection details", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Relationship", { exact: true })
    .selectOption("supports");
  await expect(page.getByLabel("Direction", { exact: true })).toHaveValue(
    "forward",
  );
  await page.getByLabel("Label", { exact: true }).fill("makes possible");
  await page.getByLabel("Line style", { exact: true }).selectOption("dashed");
  await expect(
    page
      .locator(".react-flow__edge-text")
      .filter({ hasText: "makes possible" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reverse connection", exact: true })
    .click();
  await expect(page.locator(".edge-endpoints > span").first()).toHaveText(
    "User research",
  );
  await expect(page.locator(".edge-endpoints > span").last()).toHaveText(
    "Product discovery",
  );
  await page
    .getByRole("button", { name: "Delete connection", exact: true })
    .click();
  await expect(page.locator(".react-flow__edge")).toHaveCount(11);
});

test("rejects an invalid import without losing the current map", async ({
  page,
}) => {
  await page
    .locator('input[type="file"][accept=".json,.md,.markdown"]')
    .setInputFiles({
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"name":"An incomplete document"}'),
    });
  await expect(page.getByRole("status")).toContainText(
    "This map is missing its nodes.",
  );
  await expect(page.locator("h1")).toHaveText("Product discovery");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
});
