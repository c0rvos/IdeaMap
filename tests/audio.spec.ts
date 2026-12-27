import { test, expect, type Page } from "@playwright/test";

/** A real, playable mono WAV: a silent first quarter, then a pulsing tone. */
function wav(seconds = 2, rate = 8000) {
  const samples = seconds * rate;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const level =
      i < samples / 4
        ? 0
        : 0.4 + 0.6 * Math.abs(Math.sin((i / samples) * Math.PI * 4));
    buf.writeInt16LE(Math.round(Math.sin(i / 6) * 12000 * level), 44 + i * 2);
  }
  return buf.toString("base64");
}

async function pasteFile(
  page: Page,
  name: string,
  type: string,
  base64: string,
) {
  await page.evaluate(
    ({ name, type, base64 }) => {
      const dt = new DataTransfer();
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      dt.items.add(new File([bytes], name, { type }));
      window.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    { name, type, base64 },
  );
}

const audioTime = (page: Page, index = 0) =>
  page.evaluate(
    (i) =>
      (document.querySelectorAll(".media-audio audio")[i] as HTMLAudioElement)
        .currentTime,
    index,
  );

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) =>
    route.abort(),
  );
  await page.goto("/");
  await expect(page.locator(".react-flow__node")).toHaveCount(13);
  await page.keyboard.press("Escape");
});

test("audio card shows the full title, plays, seeks and changes speed", async ({
  page,
}) => {
  const name = "Chill Lofi Beat - Thinking about you (Official Audio).wav";
  await pasteFile(page, name, "audio/wav", wav());
  const card = page.locator(".media-node.media-audio");
  const title = card.locator(".audio-title strong");
  await expect(title).toHaveText(name);
  await expect(card.locator(".audio-title small")).toContainText("WAV");
  await expect(card.locator(".audio-time")).toHaveText("0:02");

  // The title sits above the controls and everything fits inside the card (one layout snapshot).
  const layout = await card.evaluate((el) => {
    const r = (s: string) => el.querySelector(s)!.getBoundingClientRect();
    return {
      title: r(".audio-title strong").bottom,
      rowTop: r(".audio-row").top,
      rowBottom: r(".audio-row").bottom,
      card: el.getBoundingClientRect().bottom,
    };
  });
  expect(layout.title).toBeLessThanOrEqual(layout.rowTop);
  expect(layout.rowBottom).toBeLessThanOrEqual(layout.card);

  // The real waveform was decoded: the silent opening shows as minimum-height bars.
  await expect(
    card.locator('.audio-wave span[style*="height: 12%"]').first(),
  ).toBeAttached();

  await card.getByRole("button", { name: `Play ${name}` }).click();
  await expect(card.locator(".audio-player")).toHaveClass(/is-playing/);
  await expect.poll(() => audioTime(page)).toBeGreaterThan(0.2);
  await card.getByRole("button", { name: `Pause ${name}` }).click();
  await expect(card.locator(".audio-player")).not.toHaveClass(/is-playing/);

  const wave = card.getByRole("slider", { name: `Seek in ${name}` });
  const size = (await wave.boundingBox())!;
  await wave.click({ position: { x: size.width * 0.75, y: size.height / 2 } });
  expect(Math.abs((await audioTime(page)) - 1.5)).toBeLessThan(0.2);
  await expect(card.locator(".audio-time")).toHaveText("0:01");

  await card.getByRole("button", { name: "Playback speed 1×" }).click();
  await expect(
    card.getByRole("button", { name: "Playback speed 1.5×" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        (document.querySelector(".media-audio audio") as HTMLAudioElement)
          .playbackRate,
    ),
  ).toBe(1.5);
});

test("only one audio plays at a time, and broken files say so", async ({
  page,
}) => {
  await pasteFile(page, "First take.wav", "audio/wav", wav(6));
  await pasteFile(page, "Second take.wav", "audio/wav", wav(6));
  await expect(page.locator(".media-node.media-audio")).toHaveCount(2);
  await page.getByRole("button", { name: "Play First take.wav" }).click();
  await expect(
    page.getByRole("button", { name: "Pause First take.wav" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Play Second take.wav" }).click();
  await expect(
    page.getByRole("button", { name: "Pause Second take.wav" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play First take.wav" }),
  ).toBeVisible();

  await pasteFile(
    page,
    "Broken.mp3",
    "audio/mpeg",
    Buffer.from("not really audio").toString("base64"),
  );
  const broken = page
    .locator(".media-node.media-audio")
    .filter({ hasText: "Broken.mp3" });
  await expect(broken).toContainText("Can't play this file");
  await expect(
    broken.getByRole("button", { name: "Play Broken.mp3" }),
  ).toBeDisabled();
});

test("the large viewer and audio links use the same player", async ({
  page,
}) => {
  await pasteFile(page, "Voice memo.wav", "audio/wav", wav(3));
  await page.locator(".media-node.media-audio .audio-title").dblclick();
  const dialog = page.getByRole("dialog", { name: "Voice memo.wav" });
  await expect(dialog.locator(".audio-large")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Back 10 seconds" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Forward 10 seconds" }),
  ).toBeVisible();
  await expect(dialog.locator(".audio-times")).toContainText("0:03");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "https://example.com/podcast/episode-12.mp3");
    window.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  const link = page.locator(".link-node.link-audio");
  await expect(link.locator(".audio-compact .audio-toggle")).toBeVisible();
  await expect(link.locator(".link-text strong")).toHaveText("episode-12.mp3");
});
