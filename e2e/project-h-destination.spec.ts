import { expect, test, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const root = ".project-h-destination";
const visit = '[data-ecosystem="visit-project-h"]';
const activate = '[data-project-h="activate"]';
const back = '[data-project-h="return"]';
async function inspect(page: Page) {
  return page.evaluate(() => {
    const result = window.__MSXAI_STORY_WORLD__!.inspect();
    if (result.rendererType !== "WebGLRenderer") throw Error("Renderer unavailable");
    return result;
  });
}
async function rest(page: Page) {
  await expect.poll(async () => (await inspect(page)).renderLoopActive).toBe(false);
  return inspect(page);
}
test("three visits preserve renderer state, explicit activation and cancellation", async ({page}) => {
  test.setTimeout(65000);
  await page.addInitScript(key => sessionStorage.setItem(key,"seen"),FOUNDATIONAL_SESSION_KEY);
  await page.goto("/");
  await page.locator('.entry-card [data-action="living-ecosystem"]').click();
  await page.locator('.ecosystem-labels [data-ecosystem-node="wave-glass-project-h"]').click();
  const before = await rest(page);
  for (let round=0;round<3;round++) {
    await page.locator(visit).click();
    await expect(page.locator(root)).toHaveAttribute("data-renderer","webgl");
    const active=await rest(page);
    await page.waitForTimeout(300);
    expect((await inspect(page)).renderCount).toBe(active.renderCount);
    await expect(page.locator(root)).toHaveAttribute("data-phase","observation");
    await expect(page.locator("canvas")).toHaveCount(1);
    await page.locator(activate).evaluate((button: HTMLButtonElement) => {button.click();button.click();});
    await expect(page.locator(root)).toHaveAttribute("data-phase","awakening");
    const during=await inspect(page);
    expect(during.projectH?.transitioning).toBe(true);
    await expect(page.locator(root)).toHaveAttribute("data-phase", round === 2 ? "convergence" : "seven-lights");
    if (round === 0) await page.waitForTimeout(1000);
    const lights = await inspect(page);
    expect(lights.projectH?.sevenLights.visible).toBe(true);
    expect(lights.projectH?.sevenLights.orbs).toEqual(["Viewer", "Plan", "Wave", "IU", "Entry", "Kernel"]);
    if(round===0){
      await expect(page.locator(root)).toHaveAttribute("data-phase","convergence");
      const converging = await inspect(page);
      await expect(page.locator(root)).toHaveAttribute("data-phase","passage");
      const passage = await inspect(page);
      await expect(page.locator(root)).toHaveAttribute("data-phase","intelligence",{timeout:10000});
      const settled=await rest(page);
      await page.waitForTimeout(350);
      expect((await inspect(page)).renderCount).toBe(settled.renderCount);
      console.log("Project H resources",JSON.stringify({before:{gpu:before.gpu,geometries:before.geometryCount,materials:before.materialCount,calls:before.drawCalls}, observation:{gpu:active.gpu,geometries:active.geometryCount,materials:active.materialCount,calls:active.drawCalls,particles:active.projectH?.particles}, awakening:{gpu:during.gpu,calls:during.drawCalls}, lights:{gpu:lights.gpu,geometries:lights.geometryCount,materials:lights.materialCount,calls:lights.drawCalls,details:lights.projectH?.sevenLights}, convergence:{gpu:converging.gpu,calls:converging.drawCalls}, passage:{gpu:passage.gpu,calls:passage.drawCalls}, settled:{gpu:settled.gpu,calls:settled.drawCalls}}));
    }
    await page.keyboard.press("Escape");
    await expect(page.locator(root)).toHaveAttribute("data-phase","observation");
    await expect(page.locator(activate)).toBeFocused();
    await page.locator(back).click();
    await expect(page.locator(visit)).toBeFocused();
    const after=await rest(page);
    expect(after.projectH).toBeUndefined();
    for(const key of ["gpu","geometryCount","materialCount","overviewState","cameraPosition","cameraTarget"] as const) expect(after[key]).toEqual(before[key]);
    console.log("Project H exit",round+1,JSON.stringify({gpu:after.gpu,geometries:after.geometryCount,materials:after.materialCount,calls:after.drawCalls}));
  }
});

test("shortcut travel cancels safely, consumes one arrival and returns to the Landing focus", async ({page}) => {
  test.setTimeout(45000);
  await page.addInitScript(key => sessionStorage.setItem(key,"seen"),FOUNDATIONAL_SESSION_KEY);
  await page.goto("/");
  const shortcut = page.locator('.entry-card [data-action="monday-story"]');
  const before = await rest(page);
  await shortcut.evaluate((button: HTMLButtonElement) => {button.click();button.click();});
  await expect.poll(async () => (await inspect(page)).projectHJourney?.phase).toBe("travel");
  const during = await inspect(page);
  expect(during.projectHJourney?.progress).toBeLessThan(1);
  await page.keyboard.press("Escape");
  await expect(shortcut).toBeFocused();
  const cancelled = await rest(page);
  await page.waitForTimeout(1600);
  expect((await inspect(page)).projectHJourney).toBeUndefined();
  await expect(page.locator(root)).toBeHidden();
  await shortcut.click();
  await expect(page.locator(root)).toBeVisible({timeout:10000});
  await expect(page.locator(root)).toHaveAttribute("data-phase","observation",{timeout:10000});
  await expect(page.locator(root)).toHaveAttribute("data-renderer","webgl");
  const arrived = await rest(page);
  expect(arrived.projectHJourney).toBeUndefined();
  expect(arrived.projectH?.phase).toBe("observation");
  expect(arrived.overviewState.selectedNodeId).toBe("wave-glass-project-h");
  await page.waitForTimeout(400);
  expect((await inspect(page)).renderCount).toBe(arrived.renderCount);
  await page.keyboard.press("Escape");
  await expect(shortcut).toBeFocused();
  const after = await rest(page);
  expect(after.projectH).toBeUndefined();
  expect(after.projectHJourney).toBeUndefined();
  expect(after.storyState).toEqual(before.storyState);
  expect(after.overviewState).toEqual(before.overviewState);
  after.cameraPosition.forEach((value,index) => expect(value).toBeCloseTo(before.cameraPosition[index],10));
  after.cameraTarget.forEach((value,index) => expect(value).toBeCloseTo(before.cameraTarget[index],10));
  console.log("Monday shortcut resources",JSON.stringify({baseline:before.gpu,travel:during.gpu,arrived:arrived.gpu,cancelled:cancelled.gpu,after:after.gpu,sceneBefore:cancelled.geometryCount,sceneAfter:after.geometryCount}));
  // The ecosystem rebuilds its thirteen existing edge geometries after a new entry.
  // Hidden edges may remain uploaded after cancellation, so verify no resource growth.
  expect(after.gpu.geometries).toBeLessThanOrEqual(cancelled.gpu.geometries);
  expect(after.gpu.textures).toEqual(cancelled.gpu.textures);
  expect(during.geometryCount).toBe(cancelled.geometryCount + 1);
  expect(during.materialCount).toBe(cancelled.materialCount + 1);
  // Selecting Project H warms its existing three-layer product signature cache
  // and replaces the resting edge material with the focused/receded pair.
  expect(after.geometryCount).toBe(cancelled.geometryCount + 3);
  expect(after.materialCount).toBe(cancelled.materialCount + 4);
  expect(arrived.geometryCount).toBe(after.geometryCount + 8);
  expect(arrived.materialCount).toBe(after.materialCount + 8);
  await shortcut.click();
  await expect(page.locator(root)).toBeVisible({timeout:10000});
  await expect(page.locator(root)).toHaveAttribute("data-renderer","webgl",{timeout:10000});
  const repeated = await rest(page);
  expect(repeated.geometryCount).toEqual(arrived.geometryCount);
  expect(repeated.materialCount).toEqual(arrived.materialCount);
  await page.keyboard.press("Escape");
  await expect(shortcut).toBeFocused();
  const final = await rest(page);
  expect(final.geometryCount).toEqual(after.geometryCount);
  expect(final.materialCount).toEqual(after.materialCount);
  expect(final.gpu.geometries).toBeLessThanOrEqual(after.gpu.geometries);
  expect(final.gpu.textures).toEqual(after.gpu.textures);
});


test("return during the golden passage cancels the cinematic and preserves a fresh activation", async ({page}) => {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto("/");
  await page.locator('.entry-card [data-action="living-ecosystem"]').click();
  await page.locator('.ecosystem-labels [data-ecosystem-node="wave-glass-project-h"]').click();
  await page.locator(visit).click();
  await expect(page.locator(root)).toHaveAttribute("data-renderer", "webgl");
  await page.locator(activate).press("Enter");
  await expect(page.locator(root)).toHaveAttribute("data-phase", "passage", {timeout:10000});
  await page.locator(back).click();
  await expect(page.locator(activate)).toBeFocused();
  await expect(page.locator(root)).toHaveAttribute("data-phase", "observation");
  const idle = await rest(page);
  await page.waitForTimeout(1800);
  expect((await inspect(page)).renderCount).toBe(idle.renderCount);
  await expect(page.locator(root)).toHaveAttribute("data-phase", "observation");
  await page.locator(activate).press("Space");
  await expect(page.locator(root)).toHaveAttribute("data-phase", "awakening");
  await page.keyboard.press("Escape");
  await expect(page.locator(activate)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(visit)).toBeFocused();
});
