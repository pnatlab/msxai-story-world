import { expect, test, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";
import { PROJECT_H_COPY } from "../src/projecth/content";

const visit = '[data-ecosystem="visit-project-h"]';
const destination = ".project-h-destination";
const activate = '[data-project-h="activate"]';
const back = '[data-project-h="return"]';
async function enter(page: Page, fallback = false) {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
  await page.locator(`${fallback ? ".story-list" : ".entry-card"} [data-action="living-ecosystem"]`).click();
  await page.locator(`${fallback ? ".ecosystem-list" : ".ecosystem-labels"} [data-ecosystem-node="wave-glass-project-h"]`).click();
  await page.locator(visit).click();
  await expect(page.locator(destination)).toHaveAttribute("data-phase", "observation");
  await expect(page.locator(destination)).toHaveAttribute("data-renderer", fallback ? "fallback" : "webgl");
}
test("production visual journey, responsive bilingual copy and return", async ({ page }, info) => {
  const errors: string[] = [];
  const outside: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("request", request => { if (!request.url().startsWith("http://127.0.0.1:4185/")) outside.push(request.url()); });
  await enter(page);
  await page.waitForTimeout(500);
  const capture = (name: string) => page.screenshot({ path: info.outputPath(name + ".png") });
  await capture("desktop-observation");
  await page.locator(activate).screenshot({path:info.outputPath("monday-core.png")});
  await page.locator(activate).click();
  await expect(page.locator(destination)).toHaveAttribute("data-phase", "awakening");
  await page.waitForTimeout(750);
  await capture("awakening");
  await expect(page.locator(destination)).toHaveAttribute("data-phase", "seven-lights");
  await page.waitForTimeout(1000);
  await capture("seven-lights-peak");
  await expect(page.locator(destination)).toHaveAttribute("data-phase", "convergence");
  await page.waitForTimeout(600);
  await capture("convergence");
  await expect(page.locator(destination)).toHaveAttribute("data-phase", "passage");
  await page.waitForTimeout(650);
  await capture("golden-passage");
  await expect(page.locator(destination)).toHaveAttribute("data-phase", "intelligence");
  await page.waitForTimeout(4100);
  await capture("desktop-intelligence-en");
  await page.locator('[data-project-h-locale="th"]').click();
  await capture("desktop-intelligence-th");
  for (const [width,height] of [[1280,800],[390,844],[375,667],[844,390]]) {
    await page.setViewportSize({width,height});
    for (const locale of ["en","th"] as const) {
      await page.locator(`[data-project-h-locale="${locale}"]`).click();
      await expect(page.locator("#project-h-philosophy")).toHaveText(PROJECT_H_COPY[locale].philosophy);
      await expect(page.locator(".project-h-principles p")).toHaveText([...PROJECT_H_COPY[locale].principles]);
      await expect(page.locator(back)).toBeInViewport({ratio:.995});
      expect(await page.locator(".project-h-intelligence").evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy();
      await capture(`${width}x${height}-intelligence-${locale}`);
    }
  }
  await page.locator(back).click();
  for (const [width,height] of [[1280,800],[390,844],[375,667],[844,390]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator(activate)).toBeInViewport({ratio:.995});
    await expect(page.locator(back)).toBeInViewport({ratio:.995});
    await capture(`${width}x${height}-observation`);
  }
  await page.locator(back).click();
  await expect(page.locator(visit)).toBeFocused();
  await capture("ecosystem-return");
  expect(errors).toEqual([]); expect(outside).toEqual([]);
});
test("keyboard and reduced motion, including WebGL fallback", async ({page}, info) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  for (const fallback of [false,true]) {
    await page.setViewportSize({width:390,height:844});
    await enter(page,fallback);
    await page.waitForTimeout(200);
    await expect(page.locator(destination)).toHaveAttribute("data-phase","observation");
    await page.screenshot({path:info.outputPath(fallback?"fallback-observation.png":"reduced-observation.png")});
    await page.locator(activate).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(destination)).toHaveAttribute("data-phase","intelligence");
    await expect(page.locator(".project-h-principles p").last()).toBeVisible();
    await expect(page.locator(".project-h-principles p").first()).toHaveCSS("color", "rgb(38, 58, 70)");
    await expect(page.locator('[data-project-h-locale="en"]')).toHaveCSS("color", "rgb(38, 58, 70)");
    await page.waitForTimeout(150);
    await page.screenshot({path:info.outputPath(fallback?"fallback-intelligence.png":"reduced-intelligence.png")});
    await page.keyboard.press("Escape");
    await expect(page.locator(activate)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(visit)).toBeFocused();
  }
});

test("mobile touch and context loss preserve the activation boundary", async ({ browser }, info) => {
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try {
    const page = await context.newPage();
    await enter(page);
    await page.locator(activate).tap();
    await expect(page.locator(destination)).toHaveAttribute("data-phase","awakening");
    await page.locator("canvas").evaluate(element => {
      const extension = (element as HTMLCanvasElement).getContext("webgl2")?.getExtension("WEBGL_lose_context");
      if (!extension) throw Error("Context loss extension unavailable");
      element.addEventListener("project-h-restore", () => extension.restoreContext(),{once:true});
      extension.loseContext();
    });
    await expect(page.locator(destination)).toHaveAttribute("data-renderer","fallback");
    await expect(page.locator(destination)).toHaveAttribute("data-phase","intelligence");
    await page.locator("canvas").dispatchEvent("project-h-restore");
    await expect(page.locator(destination)).toHaveAttribute("data-renderer","webgl",{timeout:15000});
    await expect(page.locator(destination)).toHaveAttribute("data-phase","intelligence");
    await page.locator(back).tap();
    await expect(page.locator(destination)).toHaveAttribute("data-phase","observation");
    await page.screenshot({path:info.outputPath("touch-restored-observation.png")});
    await page.locator(back).tap();
    await expect(page.locator(visit)).toBeFocused();
  } finally { await context.close(); }
});

test("Monday shortcut shows the ecosystem journey and restores Landing in every layout", async ({ page }, info) => {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto("./");
  const shortcut = page.locator('.entry-card [data-action="monday-story"]');
  const capture = (name: string) => page.screenshot({path:info.outputPath(name + ".png")});
  const route = page.locator(".living-ecosystem.is-monday-journey");
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  for (const [width,height] of [[1440,900],[390,844],[375,667],[844,390]]) {
    await page.setViewportSize({width,height});
    await expect(shortcut).toHaveText("Monday Story");
    await expect(shortcut).toBeInViewport({ratio:.99});
    expect(await shortcut.evaluate(button => {
      const box=button.getBoundingClientRect(), parent=button.parentElement!.getBoundingClientRect();
      return Math.abs(box.width-parent.width)<1 && box.height>=44 && box.bottom<=innerHeight+.5 && document.documentElement.scrollWidth<=innerWidth;
    })).toBe(true);
    await capture(`landing-${width}x${height}`);
    await shortcut.click();
    await expect(route).toBeVisible();
    await expect(route.locator(".ecosystem-journey-status")).toHaveText("MSxAI → Wave Glass / Project H");
    await expect(route).toHaveAttribute("data-monday-light","ice");
    await page.waitForTimeout(280);
    await capture(`route-${width}x${height}-ice`);
    await expect(route).toHaveAttribute("data-monday-light","gold");
    await capture(`route-${width}x${height}-gold`);
    await expect(route).toBeHidden({timeout:10000});
    await expect(page.locator(destination)).toBeVisible();
    await expect(page.locator(destination)).toHaveAttribute("data-phase","observation",{timeout:10000});
    await expect(page.locator(destination)).toHaveAttribute("data-renderer","webgl");
    await expect(page.locator(activate)).toBeEnabled();
    await page.waitForTimeout(200);
    await capture(`arrival-${width}x${height}`);
    if (width===1440) {
      await page.locator(activate).click();
      await expect(page.locator(destination)).toHaveAttribute("data-phase","awakening");
      await page.keyboard.press("Escape");
      await expect(page.locator(destination)).toHaveAttribute("data-phase","observation");
    }
    await page.locator(back).click();
    await expect(shortcut).toBeFocused();
  }
  await page.locator('.story-header [data-locale="th"]').click();
  await expect(shortcut).toHaveText("เรื่องราว Monday");
  await expect(shortcut).toBeInViewport({ratio:.99});
  await capture("landing-th");
  await shortcut.press("Enter");
  await expect(route).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(shortcut).toBeFocused();
  await page.waitForTimeout(3000);
  await expect(page.locator(destination)).toBeHidden();
  expect(errors).toEqual([]);
});

test("Monday shortcut reduced motion and no WebGL preserve deliberate activation", async ({page}, info) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  for (const fallback of [false,true]) {
    await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
    const shortcut = page.locator(`${fallback?".story-list":".entry-card"} [data-action="monday-story"]`);
    await shortcut.press("Enter");
    await expect(page.locator(destination)).toHaveAttribute("data-phase","observation");
    await expect(page.locator(".living-ecosystem.is-monday-journey")).toBeHidden();
    await expect(page.locator(destination)).toHaveAttribute("data-renderer",fallback?"fallback":"webgl");
    await page.screenshot({path:info.outputPath(fallback?"fallback-arrival.png":"reduced-arrival.png")});
    await page.locator(activate).press("Space");
    await expect(page.locator(destination)).toHaveAttribute("data-phase","intelligence");
    await page.keyboard.press("Escape");
    await expect(page.locator(activate)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(shortcut).toBeFocused();
  }
});


test("Seven Lights is composed in portrait and short landscape", async ({ page }, info) => {
  await enter(page);
  for (const [width,height] of [[1280,800], [390,844], [375,667], [844,390]]) {
    await page.setViewportSize({width,height});
    await page.locator('[data-project-h-locale="th"]').click();
    await page.locator(activate).click();
    await expect(page.locator(destination)).toHaveAttribute("data-phase", "seven-lights");
    await expect(page.locator("#project-h-seven-lights")).toHaveText("มณีเจ็ดแสง");
    await expect(page.locator(back)).toBeInViewport({ratio:.99});
    await page.waitForTimeout(1000);
    await page.screenshot({path:info.outputPath(`seven-lights-${width}x${height}.png`)});
    await page.keyboard.press("Escape");
    await expect(page.locator(activate)).toBeFocused();
    await expect(page.locator(destination)).toHaveAttribute("data-phase", "observation");
  }
});
