import { expect, test, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const os = (page: Page) => page.locator(".quiet-boot");
const phase = (page: Page, value: string) => expect(os(page)).toHaveAttribute("data-os-phase", value);
const run = (page: Page, fallback = false) => page.locator(`${fallback ? ".story-list" : ".entry-card"} [data-action="cognitive-os"]`);
const lli = (page: Page, fallback = false) => page.locator(`${fallback ? ".story-list" : ".entry-card"} [data-action="lli-story"]`);
const enter = (page: Page) => os(page).locator('[data-os="enter"]');
const back = (page: Page) => os(page).locator('[data-os="return"]');
const ecosystem = (page: Page) => page.locator(".living-ecosystem");
const gateway = (page: Page) => page.locator(".lli-destination");
const sizes = [[1440,900], [1280,800], [390,844], [375,667], [844,390]];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
});

test("production visual review across five layouts and both languages", async ({ page }, info) => {
  test.setTimeout(90000);
  await page.goto("./");
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(run(page)).toBeInViewport({ ratio: 1 });
    await expect(lli(page)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const save = (name: string) => page.screenshot({ path: info.outputPath(`${width}x${height}-${name}.png`) });
    await save("landing");
    await run(page).click();
    await phase(page, "boot");
    await page.waitForTimeout(730);
    await save("dark");
    await phase(page, "identity");
    await expect(enter(page)).toBeInViewport({ ratio: 1 });
    await expect(os(page).locator("footer")).toBeInViewport({ ratio: 1 });
    const reserved = await enter(page).boundingBox();
    await expect(os(page)).toHaveAttribute("data-principle-phase", "complete");
    expect(await enter(page).boundingBox()).toEqual(reserved);
    await save("identity-en");
    await os(page).locator('[data-os-locale="th"]').click();
    await expect(os(page)).toHaveAttribute("lang", "th");
    await expect(enter(page)).toBeInViewport({ ratio: 1 });
    await expect(os(page)).toHaveAttribute("data-principle-phase", "complete");
    await expect(os(page).locator("footer")).toBeInViewport({ ratio: 1 });
    await save("identity-th");
    await os(page).locator('[data-os-locale="en"]').click();
    await back(page).click();
    await expect(run(page)).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await run(page).click();
  await phase(page, "identity");
  await os(page).locator(".quiet-boot__mark").screenshot({ path: info.outputPath("logo.png") });
  await expect(os(page)).toHaveAttribute("data-principle-phase", "typing");
  await page.waitForTimeout(750);
  await page.screenshot({ path: info.outputPath("principle-mid-reveal.png") });
  await enter(page).click();
  await expect(os(page)).toHaveAttribute("data-principle-phase", "idle");
  await phase(page, "ecosystem-transition");
  await page.waitForTimeout(650);
  await page.screenshot({ path: info.outputPath("ecosystem-reveal.png") });
  await expect(os(page)).toBeHidden();
  await expect(ecosystem(page).locator("h1")).toBeFocused();
  await page.screenshot({ path: info.outputPath("ecosystem.png") });
  await ecosystem(page).locator('[data-ecosystem="exit"]').click();
  await expect(run(page)).toBeFocused();
});

test("boot waits for consent, supports cancellation and restores the entry control", async ({ page }) => {
  await page.goto("./");
  await run(page).press("Space");
  await phase(page, "boot");
  await page.keyboard.press("Escape");
  await expect(run(page)).toBeFocused();
  await run(page).evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await phase(page, "boot");
  await phase(page, "identity");
  await expect(os(page)).toHaveAttribute("data-principle-phase", "typing");
  await expect(ecosystem(page)).toBeHidden();
  await enter(page).evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await phase(page, "ecosystem-transition");
  await page.keyboard.press("Escape");
  await expect(run(page)).toBeFocused();
  await expect(ecosystem(page)).toBeHidden();
  await page.waitForTimeout(1700);
  await expect(os(page)).toBeHidden();
});

for (const fallback of [false, true]) {
  test(`reduced motion and direct LLI entry with ${fallback ? "fallback" : "WebGL"}`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const external: string[] = [];
    page.on("request", request => { if (new URL(request.url()).origin !== "http://127.0.0.1:4185") external.push(request.url()); });
    await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
    await run(page, fallback).press("Enter");
    await phase(page, "identity");
    await expect(os(page)).toHaveAttribute("data-principle-phase", "complete");
    await expect(os(page).locator("[data-os-principle-visible]")).toHaveText("Preserve meaningful human agency with the minimum necessary human burden.");
    await expect(ecosystem(page)).toBeHidden();
    await page.screenshot({ path: info.outputPath("reduced-motion.png") });
    await enter(page).press("Space");
    await expect(ecosystem(page)).toBeVisible();
    await expect(os(page)).toBeHidden();
    if (fallback) await expect(page.locator("canvas")).toHaveCount(0);
    await ecosystem(page).locator('[data-ecosystem="exit"]').click();
    await expect(run(page, fallback)).toBeFocused();
    await lli(page, fallback).press("Enter");
    await expect(gateway(page)).toHaveAttribute("data-lli-phase", "gateway");
    await expect(gateway(page)).toHaveAttribute("data-renderer", fallback ? "fallback" : "webgl");
    await page.screenshot({ path: info.outputPath("lli-gateway.png") });
    await gateway(page).locator('[data-lli="enter"]').press("Enter");
    await expect(gateway(page)).toHaveAttribute("data-lli-phase", "galaxy");
    await page.keyboard.press("Escape");
    await expect(lli(page, fallback)).toBeFocused();
    expect(external).toEqual([]);
  });
}

test("record the full Principle Reveal and early agency handoff", async ({ page }, info) => {
  await page.goto("./");
  await run(page).click();
  await phase(page, "identity");
  await expect(os(page)).toHaveAttribute("data-principle-phase", "waiting");
  await page.waitForTimeout(280);
  await page.screenshot({ path: info.outputPath("ring-pulse.png") });
  await expect(os(page)).toHaveAttribute("data-principle-phase", "complete");
  await page.waitForTimeout(600);
  await enter(page).click();
  await expect(os(page)).toBeHidden();
  await expect(ecosystem(page)).toBeVisible();
  await ecosystem(page).locator('[data-ecosystem="exit"]').click();
  await run(page).click();
  await expect(os(page)).toHaveAttribute("data-principle-phase", "typing");
  await page.waitForTimeout(1000);
  await page.screenshot({ path: info.outputPath("before-early-enter.png") });
  await enter(page).click();
  await expect(os(page)).toHaveAttribute("data-principle-phase", "idle");
  await expect(os(page)).toBeHidden();
  await page.screenshot({ path: info.outputPath("early-enter-ecosystem.png") });
});
