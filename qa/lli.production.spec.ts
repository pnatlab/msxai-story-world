import { expect, test, type Page } from "@playwright/test";
import { LLI_COPY } from "../src/lli/content";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const visit = '[data-ecosystem="visit-lli"]';
async function enter(page: Page) {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto("./");
  await page.locator('.entry-card [data-action="living-ecosystem"]').click();
  await page.locator('.ecosystem-labels [data-ecosystem-node="lli"]').click();
  await page.locator(visit).click();
  await expect(page.locator(".lli-destination")).toHaveAttribute("data-renderer", "webgl");
  expect(await page.evaluate(() => window.__MSXAI_STORY_WORLD__)).toBeUndefined();
}

async function checkLayout(page: Page) {
  await expect(page.locator(".lli-gateway")).toBeHidden();
  await expect.poll(() => page.locator(".lli-body").evaluate(body => {
    const issues: string[] = [];
    const fits = (rect: DOMRect) => rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
    if (body.scrollWidth > body.clientWidth || document.documentElement.scrollWidth > innerWidth) issues.push("overflow");
    const buttons = [...body.querySelectorAll<HTMLButtonElement>("[data-lli-star]")];
    const labels = buttons.map(button => button.querySelector("span")!.getBoundingClientRect());
    buttons.forEach((button, i) => {
      const box = button.getBoundingClientRect();
      const star = button.querySelector("i")!.getBoundingClientRect();
      const hit = document.elementFromPoint(star.x + star.width/2, star.y + star.height/2);
      if (!fits(box) || box.height < 44 || !button.contains(hit)) issues.push("target " + button.dataset.lliStar);
      const label = labels[i];
      if (labels.some((other, j) => j !== i && other.left < label.right && other.right > label.left &&
        other.top < label.bottom && other.bottom > label.top)) issues.push("overlap " + button.dataset.lliStar);
    });
    const copy = body.querySelector(".lli-selection:not([hidden]) p, .lli-definition[aria-hidden=false] p")!;
    if (!fits(copy.getBoundingClientRect())) issues.push("reading");
    return issues;
  })).toEqual([]);
  await expect(page.locator('[data-lli="return"]')).toBeInViewport({ ratio: 1 });
}

test("built galaxy preserves bilingual reading, focus, navigation and star hit areas", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await enter(page);
  const sizes = [[1440,900], [1280,800], [390,844], [375,667], [844,390]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const locale of ["en", "th"] as const) {
      await page.locator(`[data-lli-locale="${locale}"]`).click();
      await expect(page.locator('[data-lli="enter"]')).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: info.outputPath(`${width}x${height}-${locale}-gateway.png`) });
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-lli-locale="en"]').click();
  await page.locator('[data-lli="enter"]').click();
  await expect(page.locator(".lli-destination")).toHaveAttribute("data-lli-phase", "galaxy");
  for (const [width, height] of [[1440,900], [1280,800], [390,844], [375,667], [844,390]]) {
    await page.setViewportSize({ width, height });
    for (const locale of ["en", "th"] as const) {
      await page.locator(`[data-lli-locale="${locale}"]`).click();
      await expect(page.locator(".lli-definition p")).toHaveText(LLI_COPY[locale].definition);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(200);
      await checkLayout(page);
      const capture = (state: string) => page.screenshot({ path: info.outputPath(`${width}x${height}-${locale}-${state}.png`) });
      await capture("overview");
      const id = locale === "th" ? "human" : width === 390 ? "investment" : "research";
      await page.locator(`[data-lli-star="${id}"]`).click();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(1050);
      await checkLayout(page);
      await capture(id);
      await page.locator('[data-lli="overview"]').click();
      await page.waitForTimeout(950);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-lli-locale="en"]').click();
  await page.locator('[data-lli="return"]').click();
  await expect(page.locator(visit)).toBeFocused();
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("return.png") });
  expect(errors).toEqual([]);
});

test("touch entry, domain selection and exit from the mobile ecosystem", async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await enter(page);
    await page.locator('[data-lli="core"]').tap();
    await expect(page.locator(".lli-destination")).toHaveAttribute("data-lli-phase", "galaxy");
    await page.locator('[data-lli-star="personal"]').tap();
    await expect(page.locator(".lli-selection p:first-of-type")).toHaveText("Shared meaning grows through context.");
    await page.locator('[data-lli-locale="th"]').tap();
    await expect(page.locator(".lli-selection p:first-of-type")).toHaveText("ความหมายร่วมกันเติบโตผ่านบริบท");
    await page.locator('[data-lli="return"]').tap();
    await expect(page.locator(visit)).toBeFocused();
    await page.screenshot({ path: info.outputPath("mobile-return.png") });
  } finally {
    await context.close();
  }
});

test("Visit remains fully exposed before entry in short landscape and mobile fallback", async ({ page }, info) => {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const fallback of [false, true]) {
    await page.setViewportSize(fallback ? { width: 390, height: 844 } : { width: 844, height: 390 });
    await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
    await page.locator(`${fallback ? ".story-list" : ".entry-card"} [data-action="living-ecosystem"]`).click();
    await page.locator(`${fallback ? ".ecosystem-list" : ".ecosystem-labels"} [data-ecosystem-node="lli"]`).click();
    await expect(page.locator(visit)).toBeInViewport({ ratio: 1 });
    if (fallback) {
      const list = (await page.locator(".ecosystem-list").boundingBox())!;
      const detail = (await page.locator(".ecosystem-detail").boundingBox())!;
      expect(list.y + list.height).toBeLessThan(detail.y);
    }
    await page.screenshot({ path: info.outputPath(fallback ? "fallback-entry.png" : "landscape-entry.png") });
    await page.locator(visit).click();
    await expect(page.locator(".lli-destination")).toHaveAttribute("data-renderer", fallback ? "fallback" : "webgl");
    await page.screenshot({ path: info.outputPath(fallback ? "fallback-gateway.png" : "reduced-motion-gateway.png") });
    await page.locator('[data-lli="enter"]').press("Space");
    await expect(page.locator(".lli-destination")).toHaveAttribute("data-lli-phase", "galaxy");
    await checkLayout(page);
    await page.screenshot({ path: info.outputPath(fallback ? "fallback-galaxy.png" : "reduced-motion-galaxy.png") });
  }
});

test("record the approach, expansion and a complete orbit in the built destination", async ({ page }, info) => {
  const entry = async () => {
    await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
    await page.goto("./");
    await page.locator('.entry-card [data-action="living-ecosystem"]').click();
    await page.locator('.ecosystem-labels [data-ecosystem-node="lli"]').click();
  };
  await entry();
  await page.locator(visit).click();
  await expect(page.locator(".lli-destination")).toHaveAttribute("data-renderer", "webgl");
  await page.waitForTimeout(500);
  await page.locator('[data-lli="core"]').screenshot({ path: info.outputPath("intention-core.png") });
  await page.locator('[data-lli="enter"]').click();
  await expect(page.locator(".lli-destination")).toHaveAttribute("data-lli-phase", "expanding");
  await page.waitForTimeout(1800);
  await page.screenshot({ path: info.outputPath("expansion.png") });
  await expect(page.locator(".lli-destination")).toHaveAttribute("data-lli-phase", "galaxy");
  await page.waitForTimeout(600);
  const map = (await page.locator(".lli-map").boundingBox())!;
  const x = map.x + map.width*.88;
  const y = map.y + map.height*.5;
  await page.mouse.move(x,y);
  await page.mouse.down();
  // 520 px corresponds to one revolution. Sample the physically different views along it.
  for (let i = 1; i <= 4; i++) {
    await page.mouse.move(x-i*131, y, { steps: 32 });
    await page.waitForTimeout(275);
    if (i < 3) await page.screenshot({ path: info.outputPath(i === 1 ? "orbit-side.png" : "orbit-rear.png") });
  }
  await page.mouse.up();
  await expect(page.locator(".lli-selection")).toBeHidden();
  await page.locator('[data-lli="overview"]').click();
  await page.waitForTimeout(780);
  await page.locator('[data-lli="return"]').click();
  await expect(page.locator(visit)).toBeFocused();
});
