import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await page.keyboard.press("Escape");
});

test("PDF modal opens tall vertically for full paper reading", async ({ page }) => {
  const dummyPdf = "%PDF-1.4 sample pdf content for vertical reading";
  const base64 = Buffer.from(dummyPdf).toString("base64");

  await page.evaluate((b64) => {
    const dt = new DataTransfer();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    dt.items.add(new File([bytes], "TD1-correction.pdf", { type: "application/pdf" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, base64);

  const docNode = page.locator(".media-node.media-doc").filter({ hasText: "TD1-correction.pdf" });
  await expect(docNode).toBeVisible();

  // Double click to open the vertical viewer
  await docNode.dblclick();

  const modal = page.locator(".doc-viewer-modal");
  await expect(modal).toBeVisible();
  await expect(modal).toContainText("TD1-correction.pdf");

  // Verify the modal and iframe have tall vertical dimensions (not squished to 58vh/short height)
  const viewerBox = await modal.locator(".image-viewer.is-doc").boundingBox();
  expect(viewerBox).not.toBeNull();
  expect(viewerBox!.height).toBeGreaterThan(480);

  const iframe = modal.locator("iframe.media-frame-pdf");
  await expect(iframe).toBeVisible();
  const iframeSrc = await iframe.getAttribute("src");
  expect(iframeSrc).toContain("#view=FitH");
});

test("readable code files (.rs, .py, .json) show syntax/line numbers and copy button", async ({ page }) => {
  const rustCode = `fn main() {
    println!("Hello from Rust on IdeaMap!");
    let nodes = vec!["Idea 1", "Idea 2"];
    for n in nodes {
        println!("Node: {}", n);
    }
}`;
  const base64 = Buffer.from(rustCode).toString("base64");

  await page.evaluate((b64) => {
    const dt = new DataTransfer();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    dt.items.add(new File([bytes], "algorithm.rs", { type: "text/x-rust" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, base64);

  const rustNode = page.locator(".media-node.media-doc").filter({ hasText: "algorithm.rs" });
  await expect(rustNode).toBeVisible();
  await expect(rustNode.locator(".doc-badge")).toHaveText("RUST");

  await rustNode.dblclick();

  const modal = page.locator(".doc-viewer-modal");
  await expect(modal).toBeVisible();
  await expect(modal.locator(".doc-badge-pill")).toContainText("RS");
  await expect(modal.locator(".doc-line")).toHaveCount(7);
  await expect(modal.locator(".doc-code")).toContainText("Hello from Rust on IdeaMap!");
  await expect(modal.getByRole("button", { name: "Copy code" })).toBeVisible();
});

test("CSV files render as structured readable tables", async ({ page }) => {
  const csvData = `ID,Task,Status,Priority
1,Design canvas,Done,High
2,Vertical PDF,Done,Urgent
3,Test extensions,In Progress,Medium`;
  const base64 = Buffer.from(csvData).toString("base64");

  await page.evaluate((b64) => {
    const dt = new DataTransfer();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    dt.items.add(new File([bytes], "backlog.csv", { type: "text/csv" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, base64);

  const csvNode = page.locator(".media-node.media-doc").filter({ hasText: "backlog.csv" });
  await expect(csvNode).toBeVisible();
  await expect(csvNode.locator(".doc-badge")).toHaveText("CSV");

  await csvNode.dblclick();

  const modal = page.locator(".doc-viewer-modal");
  await expect(modal).toBeVisible();
  await expect(modal.locator(".doc-badge-pill")).toContainText("CSV");
  await expect(modal.locator(".doc-table th")).toHaveCount(5); // row num + 4 cols
  await expect(modal.locator(".doc-table tbody tr")).toHaveCount(3);
  await expect(modal.locator(".doc-table")).toContainText("Vertical PDF");
});
