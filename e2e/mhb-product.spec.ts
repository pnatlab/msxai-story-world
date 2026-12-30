import { expect, test } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

test("MHB pauses the shared renderer and restores the selected camera and resources", async ({page}) => {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const inspect = () => page.evaluate(() => {
    const state = window.__MSXAI_STORY_WORLD__!.inspect();
    if (state.rendererType !== "WebGLRenderer") throw Error("Expected shared renderer");
    return { camera:state.cameraPosition, target:state.cameraTarget, gpu:state.gpu,
      geometry:state.geometryCount, materials:state.materialCount, selection:state.overviewState,
      active:state.renderLoopActive, frames:state.renderCount };
  });
  await page.locator('.entry-card [data-action="living-ecosystem"]').click();
  await page.locator('.ecosystem-labels [data-ecosystem-node="mhb"]').click();
  const entry = page.locator('[data-ecosystem="visit-mhb"]');
  await expect.poll(async () => (await inspect()).active).toBe(false);
  const before = await inspect();
  for (let i = 0; i < 3; i++) {
    await entry.click();
    await expect(page.locator(".mhb-product")).toBeVisible();
    const paused = await inspect();
    expect(paused.active).toBe(false);
    await page.locator('[data-screen="reflection"]').click();
    await page.waitForTimeout(150);
    expect(await inspect()).toEqual(paused);
    await page.keyboard.press("Escape");
    await expect(entry).toBeFocused();
    await expect.poll(async () => (await inspect()).active).toBe(false);
    const after = await inspect();
    expect(after).toEqual({...before, frames:after.frames});
  }
  console.log("MHB shared resources", JSON.stringify(await inspect()));
});
