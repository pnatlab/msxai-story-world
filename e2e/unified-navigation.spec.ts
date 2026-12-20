import { test, expect, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const global = (page: Page, target: string) => page.locator(`[data-global-nav="${target}"]:visible`);
const entry = (page: Page, action: string) => page.locator(`.entry-card [data-action="${action}"]`);
async function inspection(page: Page) {
  return page.evaluate(() => {
    const result = window.__MSXAI_STORY_WORLD__!.inspect();
    if (result.rendererType !== 'WebGLRenderer') throw Error('Shared renderer unavailable');
    return result;
  });
}
async function idle(page: Page) {
  await expect.poll(async () => (await inspection(page)).renderLoopActive, { timeout: 15000 }).toBe(false);
  return inspection(page);
}

test("shared renderer releases destination-owned resources after repeated global exits", async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto('/');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const destinations = [
    ['mindhome-story', '.mindhome-destination'], ['mss-story', '.mss-destination'],
    ['lli-story', '.lli-destination'], ['monday-story', '.project-h-destination'], ['nutuensai-story', '.nts-view'],
  ];
  const snapshots = [];
  for (let round = 0; round < 2; round++) {
    for (const [shortcut, root] of destinations) {
      await entry(page, shortcut).click();
      await expect(page.locator(root)).toBeVisible();
      await idle(page);
      await global(page, 'home').click();
      await expect(page.locator(root)).toBeHidden();
      const after = await idle(page);
      expect(after.storyState).toMatchObject({ entryOpen: true, beatIndex: 0, mode: 'guided', aboutOpen: false });
      expect(after.overviewState.open).toBe(false);
      expect(after.nts).toBeUndefined();
      expect(after.mindhome).toBeUndefined();
      expect(after.mss).toBeUndefined();
      expect(after.lli).toBeUndefined();
      expect(after.projectH).toBeUndefined();
      expect(after.projectHJourney).toBeUndefined();
      expect(after.gpu.textures).toBe(0);
      await expect(page.locator('canvas.story-canvas')).toHaveCount(1);
      await page.waitForTimeout(120);
      expect((await inspection(page)).renderCount).toBe(after.renderCount);
      snapshots.push({ shortcut, round, gpu: after.gpu, geometries: after.geometryCount, materials: after.materialCount, frames: after.renderCount });
    }
  }
  console.log('Global navigation resource snapshots', JSON.stringify(snapshots));
  const last = snapshots.at(-1)!;
  const warm = snapshots[destinations.length - 1];
  expect(last.geometries).toBe(warm.geometries);
  expect(last.materials).toBe(warm.materials);
  expect(last.gpu).toEqual(warm.gpu);
});

test("global navigation cancels a pending return, modal reveal and consecutive requests", async ({ page }) => {
  test.setTimeout(60000);
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto('/');
  await entry(page, 'mss-story').click();
  await expect(page.locator('.mss-destination')).toHaveAttribute('data-renderer', 'webgl');
  await page.locator('.mss-orb').click();
  // A modal retains its Close/Escape contract; navigation remains available after it closes.
  await expect(page.locator('.mss-destination')).toHaveAttribute('data-workspace', 'open');
  await page.keyboard.press('Escape');
  await global(page, 'home').click();
  await expect(entry(page, 'begin')).toBeFocused();
  await entry(page, 'nutuensai-story').click();
  await expect(page.locator('.nts-view')).toBeVisible({ timeout: 15000 });
  await global(page, 'ecosystem').evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.locator('.nts-view')).toBeHidden();
  await expect(page.locator('.living-ecosystem')).toBeVisible();
  await global(page, 'home').click();
  const after = await idle(page);
  expect(after.nts).toBeUndefined();
  expect(after.overviewState.open).toBe(false);
  await page.waitForTimeout(1000);
  await expect(entry(page, 'begin')).toBeVisible();
});
