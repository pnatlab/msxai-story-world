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
    await expect(page.locator("canvas")).toHaveCount(1);
    await os.locator('[data-os="return"]').click();
    await expect(run).toBeFocused();
    if (i === 2) console.log("Quiet Boot resource snapshots", JSON.stringify({ baseline, ready, after: await inspect() }));
  }
});
