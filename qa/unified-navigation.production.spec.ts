import { test, expect, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const destinations = [
  { id: "nutuensai", shortcut: "nutuensai-story", visit: "visit-nts", root: ".nts-view" },
  { id: "mindhome", shortcut: "mindhome-story", visit: "visit-mindhome", root: ".mindhome-destination" },
  { id: "mss", shortcut: "mss-story", visit: "visit-mss", root: ".mss-destination" },
  { id: "lli", shortcut: "lli-story", visit: "visit-lli", root: ".lli-destination" },
  { id: "wave-glass-project-h", shortcut: "monday-story", visit: "visit-project-h", root: ".project-h-destination" },
] as const;
const nav = (page: Page, target: "home" | "ecosystem") => page.locator(`[data-global-nav="${target}"]:visible`);
const home = (page: Page) => page.locator(".entry-card");
const ecosystem = (page: Page) => page.locator(".living-ecosystem");
const entry = (page: Page, action: string) => page.locator(`.entry-card [data-action="${action}"]`);

async function setup(page: Page, fallback = false, reduced = true) {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
}

async function assertHome(page: Page, fallback = false) {
  await expect(ecosystem(page)).toBeHidden();
  await expect(fallback ? page.locator(".story-list") : home(page)).toBeVisible();
  for (const item of destinations) await expect(page.locator(item.root)).toBeHidden();
  await expect(page.locator(".quiet-boot")).toBeHidden();
}

async function assertEcosystem(page: Page, selected?: string, fallback = false) {
  await expect(ecosystem(page)).toBeVisible();
  for (const item of destinations) await expect(page.locator(item.root)).toBeHidden();
  await expect(page.locator(".quiet-boot")).toBeHidden();
  await expect(nav(page, "ecosystem")).toHaveCount(0);
  if (selected) await expect(page.locator(`${fallback ? ".ecosystem-list" : ".ecosystem-labels"} [data-ecosystem-node="${selected}"]`)).toHaveAttribute("aria-pressed", "true");
  else await expect(page.locator(".ecosystem-detail")).toBeHidden();
}

async function visit(page: Page, item: typeof destinations[number], fallback = false) {
  const node = page.locator(`${fallback ? ".ecosystem-list" : ".ecosystem-labels"} [data-ecosystem-node="${item.id}"]`);
  if (await node.getAttribute("aria-pressed") !== "true") await node.click();
  await page.locator(`[data-ecosystem="${item.visit}"]`).click();
  await expect(page.locator(item.root)).toBeVisible();
}

async function checkControls(page: Page, root: string) {
  for (const target of ["home", "ecosystem"] as const) {
    const button = page.locator(`${root} [data-global-nav="${target}"]`);
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = await button.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(await button.evaluate(element => {
      const r = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(r.left+r.width/2, r.top+r.height/2));
    })).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test("all actual destination routes have deterministic Home and Ecosystem targets", async ({ page }, info) => {
  test.setTimeout(150000);
  await setup(page);
  await page.screenshot({ path: info.outputPath("landing.png") });
  for (const item of destinations) {
    await entry(page, item.shortcut).click();
    await expect(page.locator(item.root)).toBeVisible();
    await checkControls(page, item.root);
    await page.screenshot({ path: info.outputPath(`${item.id}-desktop.png`) });
    await nav(page, "home").press("Enter");
    await assertHome(page);
    await expect(entry(page, "begin")).toBeFocused();
    await entry(page, item.shortcut).click();
    await nav(page, "ecosystem").click();
    await assertEcosystem(page);
    await visit(page, item);
    await nav(page, "ecosystem").click();
    await assertEcosystem(page, item.id);
    await visit(page, item);
    await nav(page, "home").click();
    await assertHome(page);
  }
  await entry(page, "cognitive-os").click();
  await expect(page.locator(".quiet-boot")).toHaveAttribute("data-os-phase", "identity");
  await checkControls(page, ".quiet-boot");
  await page.screenshot({ path: info.outputPath("quiet-boot-desktop.png") });
  await nav(page, "ecosystem").click();
  await assertEcosystem(page);
  await page.screenshot({ path: info.outputPath("ecosystem-desktop.png") });
  await nav(page, "home").click();
  await entry(page, "cognitive-os").click();
  await nav(page, "home").click();
  await assertHome(page);
  for (const action of ["begin", "free"]) {
    await entry(page, action).click();
    await page.screenshot({ path: info.outputPath(`${action}-desktop.png`) });
    await nav(page, "ecosystem").click();
    await assertEcosystem(page);
    await nav(page, "home").click();
    await entry(page, action).click();
    await nav(page, "home").click();
    await assertHome(page);
  }
});

test("responsive headers, localization and direct return from compact layouts", async ({ page }, info) => {
  test.setTimeout(150000);
  await setup(page);
  for (const [width, height] of [[1280,800], [390,844], [375,667], [844,390]]) {
    await page.setViewportSize({ width, height });
    await page.locator('.story-header [data-locale="th"]').click();
    await expect(nav(page, "ecosystem")).toHaveAccessibleName("ระบบนิเวศ");
    await page.screenshot({ path: info.outputPath(`landing-${width}x${height}-th.png`) });
    for (const item of destinations) {
      await entry(page, item.shortcut).click();
      const root = page.locator(item.root);
      await expect(root).toBeVisible();
      await checkControls(page, item.root);
      await expect(nav(page, "home")).toHaveAccessibleName("กลับหน้าแรก");
      await page.screenshot({ path: info.outputPath(`${item.id}-${width}x${height}-th.png`) });
      await nav(page, "home").click();
      await assertHome(page);
      await expect(page.locator("html")).toHaveAttribute("lang", "th");
    }
    await entry(page, "cognitive-os").click();
    await checkControls(page, ".quiet-boot");
    await page.screenshot({ path: info.outputPath(`quiet-boot-${width}x${height}-th.png`) });
    await nav(page, "home").click();
  }
});

test("active cinematic cancellation and nested views return without stale arrivals", async ({ page }, info) => {
  test.setTimeout(90000);
  await setup(page, false, false);
  await entry(page, "monday-story").click();
  await nav(page, "home").click();
  await assertHome(page);
  await page.waitForTimeout(3000);
  await assertHome(page);
  await entry(page, "monday-story").click();
  await expect(page.locator(".project-h-destination")).toHaveAttribute("data-renderer", "webgl", { timeout: 15000 });
  await page.locator('[data-project-h="activate"]').click();
  await expect(page.locator(".project-h-destination")).toHaveAttribute("data-phase", "seven-lights");
  await page.screenshot({ path: info.outputPath("seven-lights-navigation.png") });
  await nav(page, "ecosystem").click();
  await assertEcosystem(page);
  await nav(page, "home").click();
  await entry(page, "lli-story").click();
  await page.locator('[data-lli="enter"]').click();
  await nav(page, "home").click();
  await entry(page, "cognitive-os").click();
  await nav(page, "ecosystem").click();
  await assertEcosystem(page);
  await nav(page, "home").click();
  await entry(page, "nutuensai-story").click();
  await nav(page, "home").click();
  await assertHome(page);
  await page.waitForTimeout(2500);
  await assertHome(page);
});

test("no-WebGL navigation reaches every story through the ecosystem list", async ({ page }, info) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, true);
  await expect(page.locator("canvas")).toHaveCount(0);
  for (const item of destinations) {
    await nav(page, "ecosystem").click();
    await visit(page, item, true);
    await checkControls(page, item.root);
    await page.screenshot({ path: info.outputPath(`fallback-${item.id}.png`) });
    await nav(page, "ecosystem").click();
    await assertEcosystem(page, item.id, true);
    await visit(page, item, true);
    await nav(page, "home").click();
    await assertHome(page, true);
  }
});

test("touch, nested reading states and fallback shortcuts use the same navigation", async ({ browser }, info) => {
  test.setTimeout(90000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce", baseURL: info.project.use.baseURL });
  try {
    const page = await context.newPage();
    await setup(page);
    await entry(page, "begin").tap();
    await page.locator('[data-nutuensai-entry="human"]').tap();
    await expect(page.locator(".nts-view")).toBeVisible();
    await page.locator('[data-nts="dom"]').tap();
    await page.locator(".nts-memory-nav button").first().tap();
    await expect(page.locator(".nts-caption")).toBeVisible();
    await page.screenshot({ path: info.outputPath("nts-dom-reading.png") });
    await nav(page, "home").tap();
    await assertHome(page);
    await entry(page, "lli-story").tap();
    await page.locator('[data-lli="enter"]').tap();
    await expect(page.locator(".lli-destination")).toHaveAttribute("data-lli-phase", "galaxy");
    await page.screenshot({ path: info.outputPath("lli-galaxy-mobile.png") });
    await nav(page, "ecosystem").tap();
    await assertEcosystem(page);
    await nav(page, "home").tap();
    await entry(page, "monday-story").tap();
    await page.locator('[data-project-h="activate"]').tap();
    await expect(page.locator(".project-h-destination")).toHaveAttribute("data-phase", "intelligence");
    await expect.poll(() => nav(page, "home").locator("svg").evaluate(svg => getComputedStyle(svg).stroke)).toBe("rgb(23, 62, 85)");
    await expect.poll(() => page.locator('[data-project-h-locale="en"]').evaluate(button => getComputedStyle(button).color)).toBe("rgb(38, 58, 70)");
    await page.screenshot({ path: info.outputPath("monday-intelligence-mobile.png") });
    await nav(page, "home").tap();
    await entry(page, "mss-story").tap();
    await page.locator(".mss-orb").tap();
    await expect(page.locator(".mss-workspace")).toBeVisible();
    await page.locator('[data-mss-return-workspace]').tap();
    await assertEcosystem(page);
    await nav(page, "home").tap();
    await setup(page, true);
    for (const shortcut of ["lli-story", "monday-story", "cognitive-os"]) {
      await page.locator(`.story-list [data-action="${shortcut}"]`).tap();
      await nav(page, "home").tap();
      await assertHome(page, true);
    }
    await page.locator('[data-nutuensai-entry="fallback"]').tap();
    await expect(page.locator(".nts-view")).toBeVisible();
    await nav(page, "ecosystem").tap();
    await assertEcosystem(page, undefined, true);
  } finally { await context.close(); }
});


test("the opening prelude can be interrupted with direct global navigation", async ({ page }, info) => {
  await page.goto("./");
  await expect(page.locator(".foundational-opening")).toBeVisible();
  await expect(page.locator(".foundational-opening [data-global-nav=home]")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("opening-navigation.png") });
  await nav(page, "ecosystem").click();
  await expect(page.locator(".foundational-opening")).toHaveCount(0);
  await assertEcosystem(page);
  await nav(page, "home").click();
  await assertHome(page);
});


test("Story List can go directly Home or Ecosystem without reading a chapter", async ({ page }, info) => {
  await setup(page);
  await page.locator('[data-action="story-list"]').click();
  await expect(page.locator(".story-list")).toBeVisible();
  await expect(nav(page, "home")).toBeVisible();
  await page.screenshot({ path: info.outputPath("story-list-navigation.png") });
  await nav(page, "home").click();
  await expect(page.locator(".story-list")).toBeHidden();
  await assertHome(page);
  await entry(page, "begin").click();
  await page.locator('[data-action="story-list"]').click();
  await nav(page, "ecosystem").click();
  await assertEcosystem(page);
  await nav(page, "home").click();
  await expect(page.locator(".story-list")).toBeHidden();
  await assertHome(page);
});
