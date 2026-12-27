import { test, expect, type Page } from "@playwright/test";

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jU1EAAAAASUVORK5CYII=";

async function pasteText(page: Page, text: string) {
  await page.evaluate((value) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", value);
    window.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, text);
}

async function pasteImage(page: Page) {
  await page.evaluate((base64) => {
    const dt = new DataTransfer();
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    dt.items.add(new File([bytes], "Sketch.png", { type: "image/png" }));
    window.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, PNG);
}

test.beforeEach(async ({ page }) => {
  // Keep the tests offline and deterministic: block every request that leaves the app.
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) =>
    route.abort(),
  );
  await page.goto("/");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await page.waitForTimeout(400);
});

test("files and links never open the idea details panel", async ({ page }) => {
  await page.locator('.react-flow__node[data-id="explore"]').click();
  await expect(page.getByText("Idea details")).toBeVisible();

  await page.keyboard.press("Escape");
  await pasteImage(page);
  await page.locator(".media-node").click();
  await expect(page.getByText("Idea details")).toBeHidden();

  await pasteText(page, "https://vimeo.com/76979871");
  await page.locator(".link-node .link-bar").click();
  await expect(page.getByText("Idea details")).toBeHidden();
});

test("a pasted YouTube link plays right inside the map", async ({ page }) => {
  await page.keyboard.press("Escape");
  await pasteText(page, "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42");
  const card = page.locator(".link-node.brand-youtube");
  await expect(card).toBeVisible();
  await expect(card).toContainText("YouTube");
  await expect(page.getByText("Idea details")).toBeHidden();

  const pagesBefore = page.context().pages().length;
  await card.getByRole("button", { name: /^Play/ }).click();
  await expect(card.locator("iframe")).toHaveAttribute(
    "src",
    /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?autoplay=1.*start=42/,
  );
  expect(page.context().pages().length).toBe(pagesBefore);

  // Stop returns the card to its thumbnail.
  await card.getByRole("button", { name: "Stop playing" }).click();
  await expect(card.locator("iframe")).toHaveCount(0);
});

test("a TikTok link added next to an idea is connected to it and plays in place", async ({
  page,
}) => {
  await page.locator('.react-flow__node[data-id="explore"]').click();
  await page.getByRole("button", { name: "Add a link or video (L)" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a link" });
  await dialog
    .locator("#link-url")
    .fill("https://www.tiktok.com/@scout2015/video/6718335390845095173");
  await expect(dialog.locator(".link-detect")).toContainText("TikTok");
  await expect(dialog.locator(".link-detect")).toContainText(
    "Plays right here",
  );
  await expect(dialog).toContainText("Solutions");
  await dialog.getByRole("button", { name: "Add to map" }).click();

  const tiktok = page.locator(".link-node.brand-tiktok");
  await expect(tiktok).toBeVisible();
  await expect(page.locator(".react-flow__edge")).toHaveCount(13);
  const beside = await page.evaluate(() => {
    const idea = document
      .querySelector('.react-flow__node[data-id="explore"]')!
      .getBoundingClientRect();
    const card = document
      .querySelector(".react-flow__node-link")!
      .getBoundingClientRect();
    return card.left > idea.right;
  });
  expect(beside).toBe(true);

  await tiktok.getByRole("button", { name: /^Play/ }).click();
  await expect(tiktok.locator("iframe")).toHaveAttribute(
    "src",
    /tiktok\.com\/player\/v1\/6718335390845095173/,
  );
});

test("Instagram reels play in place and Vimeo opens in the large in-app player", async ({
  page,
}) => {
  await page.keyboard.press("Escape");
  await pasteText(page, "https://www.instagram.com/reel/C1a2B3c4D5e/?igsh=abc");
  const reel = page.locator(".link-node.brand-instagram");
  await reel.getByRole("button", { name: /^Play/ }).click();
  await expect(reel.locator("iframe")).toHaveAttribute(
    "src",
    "https://www.instagram.com/reel/C1a2B3c4D5e/embed/",
  );

  await page.keyboard.press("Escape");
  await pasteText(page, "https://vimeo.com/76979871");
  await page
    .locator(".link-node.brand-vimeo")
    .getByRole("button", { name: "Open large player" })
    .click();
  const player = page.getByRole("dialog");
  await expect(player.locator("iframe")).toHaveAttribute(
    "src",
    /player\.vimeo\.com\/video\/76979871\?autoplay=1/,
  );
  await expect(
    player.getByRole("link", { name: /Open on Vimeo/ }),
  ).toHaveAttribute("target", "_blank");
});

test("a website link is a card that opens in a new tab", async ({ page }) => {
  await page.keyboard.press("Escape");
  await pasteText(page, "https://en.wikipedia.org/wiki/Mind_map");
  const web = page.locator(".link-node.brand-web");
  await expect(web).toContainText("en.wikipedia.org");
  // New items never land on top of existing ideas (checked in one layout snapshot).
  const covered = await page.evaluate(() => {
    const card = document
      .querySelector(".react-flow__node-link")!
      .getBoundingClientRect();
    return Array.from(document.querySelectorAll(".react-flow__node-idea")).some(
      (el) => {
        const b = el.getBoundingClientRect();
        return (
          card.left < b.right &&
          b.left < card.right &&
          card.top < b.bottom &&
          b.top < card.bottom
        );
      },
    );
  });
  expect(covered).toBe(false);
  await page.evaluate(() => {
    const opened: string[] = [];
    (window as unknown as { opened: string[] }).opened = opened;
    window.open = ((url?: string | URL) => {
      opened.push(String(url));
      return null;
    }) as typeof window.open;
  });
  await web.dblclick();
  expect(
    await page.evaluate(
      () => (window as unknown as { opened: string[] }).opened,
    ),
  ).toEqual(["https://en.wikipedia.org/wiki/Mind_map"]);
});

test("files dropped on an idea sit beside it without overlapping", async ({
  page,
}) => {
  const box = (await page
    .locator('.react-flow__node[data-id="explore"]')
    .boundingBox())!;
  await page.evaluate(
    ({ base64, x, y }) => {
      const dt = new DataTransfer();
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      dt.items.add(new File([bytes], "One.png", { type: "image/png" }));
      dt.items.add(new File([bytes], "Two.png", { type: "image/png" }));
      const shell = document.querySelector(".canvas-shell")!;
      shell.dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: dt,
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
        }),
      );
    },
    { base64: PNG, x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  await expect(page.locator(".media-node")).toHaveCount(2);
  await expect(page.locator(".react-flow__edge")).toHaveCount(14);
  const overlap = await page.evaluate(() => {
    const [a, b] = Array.from(
      document.querySelectorAll(".react-flow__node-media"),
    ).map((el) => el.getBoundingClientRect());
    return (
      a.left < b.right &&
      b.left < a.right &&
      a.top < b.bottom &&
      b.top < a.bottom
    );
  });
  expect(overlap).toBe(false);
});

test("an in-app copy beats an older link on the clipboard, even when clipboard writes are blocked", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() =>
    navigator.clipboard.writeText(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    ),
  );
  // Simulate a preview frame where the async clipboard API is not allowed.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () =>
      Promise.reject(new DOMException("Blocked", "NotAllowedError"));
  });
  await page.locator('.react-flow__node[data-id="explore"]').click();
  await page.keyboard.press("Control+c");
  // The browser's own copy event still put the idea on the system clipboard.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "Solutions",
  );
  await page.keyboard.press("Control+v");
  await expect(page.locator(".react-flow__node-idea")).toHaveCount(14);
  await expect(page.locator(".link-node")).toHaveCount(0);
});

test("copied map items paste as items, links persist, plain text is ignored", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.keyboard.press("Escape");
  await pasteText(page, "just some words");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);

  await pasteText(page, "youtu.be/dQw4w9WgXcQ");
  const card = page.locator(".link-node.brand-youtube");
  await expect(card).toHaveCount(1);
  await card.locator(".link-bar").click();
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await expect(card).toHaveCount(2);

  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.locator(".link-node.brand-youtube")).toHaveCount(2);
});
