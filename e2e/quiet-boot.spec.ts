import { expect, test } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

test("three Quiet Boot visits reuse the shared renderer and settle while waiting", async ({ page }) => {
  test.setTimeout(45_000);
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto("/");
  const run = page.locator('.entry-card [data-action="cognitive-os"]');
  const os = page.locator(".quiet-boot");
  const inspect = () => page.evaluate(() => {
    const data = window.__MSXAI_STORY_WORLD__!.inspect();
    if (data.rendererType !== "WebGLRenderer") throw new Error("Expected the shared renderer");
    return { geometries: data.geometryCount, materials: data.materialCount, gpu: data.gpu,
      active: data.renderLoopActive, frames: data.renderCount, entering: data.overviewState.open };
  });
  const baseline = await inspect();
  for (let i = 0; i < 3; i++) {
    await run.click();
    await expect(os).toHaveAttribute("data-os-phase", "identity");
    const ready = await inspect();
    await page.waitForTimeout(350);
    expect(await inspect()).toEqual(ready);
    expect(ready.active).toBe(false);
    expect(ready.entering).toBe(false);
    expect(ready.geometries).toBe(baseline.geometries);
    expect(ready.materials).toBe(baseline.materials);
    expect(ready.gpu).toEqual(baseline.gpu);
    await expect(os).toHaveAttribute("data-principle-phase", "complete");
    expect(await inspect()).toEqual(ready);
    await expect.poll(() => os.evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === "running").length)).toBe(0);
    await expect(page.locator("canvas")).toHaveCount(1);
    await os.locator('[data-os="return"]').click();
    await expect(run).toBeFocused();
    if (i === 2) console.log("Quiet Boot resource snapshots", JSON.stringify({ baseline, ready, after: await inspect() }));
  }
});

test("Principle reveal preserves graphemes, layout, language and the exit path", async ({ page }) => {
  test.setTimeout(45_000);
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto("/");
  const run = page.locator('.entry-card [data-action="cognitive-os"]');
  const os = page.locator(".quiet-boot");
  const visible = os.locator("[data-os-principle-visible]");
  const copy = os.locator("[data-os-principle-copy]");
  const enter = os.locator('[data-os="enter"]');
  const english = "Preserve meaningful human agency with the minimum necessary human burden.";
  const thai = "รักษาอำนาจในการกำหนดและตัดสินใจของมนุษย์ในส่วนที่มีความหมาย โดยสร้างภาระให้มนุษย์เท่าที่จำเป็นเท่านั้น";

  await run.click();
  await os.locator('[data-os-locale="th"]').click();
  await expect(os).toHaveAttribute("data-os-phase", "identity");
  await expect(os).toHaveAttribute("data-principle-phase", "waiting");
  await expect(copy).toHaveText(thai);
  await expect(visible).toHaveText("");
  await expect(enter).toBeEnabled();
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(os).toHaveAttribute("data-principle-phase", "typing");
  await expect.poll(() => visible.textContent()).not.toBe("");
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(os).toHaveAttribute("data-principle-phase", "typing");
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(os).toHaveAttribute("data-principle-phase", "typing");
  const initialBounds = await enter.boundingBox();
  const samples = await visible.evaluate(async (element, canonical) => {
    const prefixes = new Set(["", ...Array.from(new Intl.Segmenter("th", { granularity: "grapheme" }).segment(canonical),
      ({ index, segment }) => canonical.slice(0, index + segment.length))]);
    const invalid: string[] = [];
    const record = () => { if (!prefixes.has(element.textContent ?? "")) invalid.push(element.textContent ?? ""); };
    const observer = new MutationObserver(record);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    record();
    await new Promise<void>(resolve => setTimeout(resolve, 3700));
    observer.disconnect();
    return invalid;
  }, thai);
  expect(samples).toEqual([]);
  await expect(os).toHaveAttribute("data-principle-phase", "complete");
  await expect(visible).toHaveText(thai);
  expect(await enter.boundingBox()).toEqual(initialBounds);
  await expect(enter).toBeInViewport({ ratio: 1 });
  await os.locator('[data-os="return"]').click();
  await expect(run).toBeFocused();

  await run.click();
  await expect(os).toHaveAttribute("data-principle-phase", "typing");
  await os.locator('[data-os-locale="en"]').click();
  await expect(os).toHaveAttribute("data-os-phase", "identity");
  await expect(os).toHaveAttribute("data-principle-phase", "complete");
  await expect(visible).toHaveText(english);
  await page.waitForTimeout(400);
  await expect(visible).toHaveText(english);
  await page.keyboard.press("Escape");
  await expect(run).toBeFocused();

  await run.click();
  await expect(os).toHaveAttribute("data-principle-phase", "typing");
  await page.keyboard.press("Escape");
  await expect(run).toBeFocused();
  await expect(os).toHaveAttribute("data-principle-phase", "idle");
  await run.click();
  await expect(os).toHaveAttribute("data-principle-phase", "typing");
  await os.locator('[data-os="return"]').click();
  await expect(run).toBeFocused();
  await expect(os).toHaveAttribute("data-principle-phase", "idle");

  await run.click();
  await expect(os).toHaveAttribute("data-principle-phase", "typing");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(os).toHaveAttribute("data-principle-phase", "complete");
  await expect(visible).toHaveText(english);
  await enter.click();
  await expect(os).toBeHidden();
});
