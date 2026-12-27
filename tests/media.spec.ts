import { test, expect, type Page } from "@playwright/test";

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jU1EAAAAASUVORK5CYII=";

async function dispatchFiles(
  page: Page,
  target: string,
  event: "paste" | "drop",
  files: { name: string; type: string; base64: string }[],
  at?: { x: number; y: number },
) {
  await page.evaluate(
    ({ target, event, files, at }) => {
      const dt = new DataTransfer();
      for (const f of files) {
        const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
        dt.items.add(new File([bytes], f.name, { type: f.type }));
      }
      if (event === "paste") {
        window.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: dt,
            bubbles: true,
            cancelable: true,
          }),
        );
      } else {
        const el = document.querySelector(target) as HTMLElement;
        const x = at?.x ?? 400;
        const y = at?.y ?? 400;
        el.dispatchEvent(
          new DragEvent("dragover", {
            dataTransfer: dt,
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
          }),
        );
        el.dispatchEvent(
          new DragEvent("drop", {
            dataTransfer: dt,
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
          }),
        );
      }
    },
    { target, event, files, at },
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await page.waitForTimeout(500);
});

test("pasting an image from the clipboard places it on the canvas", async ({
  page,
}) => {
  await dispatchFiles(page, "", "paste", [
    { name: "Screenshot.png", type: "image/png", base64: PNG },
  ]);
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await expect(page.locator(".media-node.media-image img")).toBeVisible();
  await expect(page.locator(".media-caption")).toContainText("Screenshot.png");
});

test("dropping a document on empty canvas creates a document card; dropping on an idea attaches it", async ({
  page,
}) => {
  const doc = {
    name: "Research plan.pdf",
    type: "application/pdf",
    base64: Buffer.from("%PDF-1.4 test").toString("base64"),
  };
  await dispatchFiles(page, ".canvas-shell", "drop", [doc], { x: 300, y: 650 });
  await expect(page.locator(".media-node.media-doc")).toContainText(
    "Research plan.pdf",
  );

  const box = await page
    .locator('.react-flow__node[data-id="explore"]')
    .boundingBox();
  await dispatchFiles(
    page,
    ".canvas-shell",
    "drop",
    [{ ...doc, name: "Notes.txt", type: "text/plain" }],
    { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 },
  );
  await expect(page.locator(".react-flow__node")).toHaveCount(15);
  await expect(page.locator(".react-flow__edge")).toHaveCount(13);
  await expect(
    page.locator(".media-node").filter({ hasText: "Notes.txt" }),
  ).toBeVisible();
});

test("a video on the canvas plays in the viewer and survives a reload", async ({
  page,
}) => {
  const video = {
    name: "Demo clip.mp4",
    type: "video/mp4",
    base64: Buffer.from("not really a video").toString("base64"),
  };
  await dispatchFiles(page, "", "paste", [video]);
  await expect(page.locator(".media-node.media-video")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.reload();
  await expect(page.locator(".react-flow__node")).toHaveCount(14);
  await page.locator(".media-node.media-video").dblclick();
  await expect(
    page.getByRole("dialog", { name: "Demo clip.mp4" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Download" })).toHaveAttribute(
    "download",
    "Demo clip.mp4",
  );
});

test("media items can be dragged and copied with the canvas clipboard", async ({
  page,
}) => {
  await dispatchFiles(page, "", "paste", [
    { name: "Moodboard.png", type: "image/png", base64: PNG },
  ]);
  await page.waitForTimeout(700);
  const item = page.locator(".media-node.media-image");
  const before = await item.boundingBox();
  await page.mouse.move(before!.x + 30, before!.y + 30);
  await page.mouse.down();
  await page.mouse.move(before!.x + 130, before!.y + 80, { steps: 10 });
  await page.mouse.up();
  const after = await item.boundingBox();
  expect(after!.x).toBeGreaterThan(before!.x + 60);

  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await expect(page.locator(".media-node.media-image")).toHaveCount(2);
});
