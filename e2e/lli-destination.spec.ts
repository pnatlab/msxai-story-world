import { expect, test, type Page } from "@playwright/test";
import { DOMAINS, LLI_COPY } from "../src/lli/content";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const visit = (page: Page) => page.locator('[data-ecosystem="visit-lli"]');
const root = (page: Page) => page.locator(".lli-destination");
const inspect = (page: Page) => page.evaluate(() => {
  const state = window.__MSXAI_STORY_WORLD__!.inspect();
  if (state.rendererType !== "WebGLRenderer") throw new Error("Missing renderer");
  return state;
});
async function rest(page: Page) {
  await expect.poll(async () => (await inspect(page)).renderLoopActive).toBe(false);
  return inspect(page);
}
async function selectLli(page: Page, fallback = false) {
  await page.goto(fallback ? "/?forceNoWebgl=1" : "/");
  await page.locator(`${fallback ? ".story-list" : ".entry-card"} [data-action="living-ecosystem"]`).click();
  await expect(visit(page)).toBeHidden();
  if (!fallback) await rest(page);
  await page.locator(`${fallback ? ".ecosystem-list" : ".ecosystem-labels"} [data-ecosystem-node="lli"]`).click();
  await expect(visit(page)).toBeVisible();
  await expect(visit(page)).toHaveAccessibleName("Visit LLI Story");
}
async function enter(page: Page, fallback = false) {
  await visit(page).press("Enter");
  await expect(root(page)).toHaveAttribute("data-renderer", fallback ? "fallback" : "webgl");
  await expect(root(page)).toHaveAttribute("data-lli-phase", "gateway");
  await expect(root(page).locator("#lli-gateway-title")).toBeFocused();
  await root(page).locator('[data-lli="enter"]').press("Enter");
  await expect(root(page)).toHaveAttribute("data-lli-phase", "galaxy", { timeout: 8000 });
  await expect(root(page).locator("#lli-title")).toBeFocused();
  await expect(root(page).locator(".lli-definition p")).toHaveText(LLI_COPY.en.definition);
  await expect(root(page).locator('[data-lli-star][aria-pressed="true"]')).toHaveCount(0);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
});

test("shared renderer stops after focus, restores the ecosystem and releases each visit", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("request", request => { if (!request.url().startsWith("http://127.0.0.1:")) errors.push(request.url()); });
  await selectLli(page);
  test.setTimeout(65000);
  const before = await rest(page);
  for (let pass = 0; pass < 3; pass++) {
    await enter(page);
    const initial = await rest(page);
    await expect(page.locator("canvas")).toHaveCount(1);
    const star = root(page).locator('[data-lli-star="research"]');
    await star.click();
    await expect(root(page).locator(".lli-selection p:first-of-type")).toHaveText("Distinguish evidence from interpretation.");
    if (pass === 0) {
      const focused = await rest(page);
      expect(focused.lli?.camera).not.toEqual(initial.lli?.camera);
      expect(focused.gpu).toEqual(initial.gpu);
      await page.waitForTimeout(350);
      expect((await inspect(page)).renderCount).toBe(focused.renderCount);
      await page.keyboard.press("Escape");
      await expect(star).toBeFocused();
      expect((await rest(page)).lli?.camera).toEqual(initial.lli?.camera);
      await page.keyboard.press("Escape");
    } else {
      await root(page).locator('[data-lli="return"]').click();
    }
    await expect(visit(page)).toBeFocused();
    const after = await rest(page);
    expect(after.lli).toBeUndefined();
    for (const key of ["gpu", "geometryCount", "materialCount", "overviewState", "storyState", "cameraPosition", "cameraTarget"] as const) {
      expect(after[key]).toEqual(before[key]);
    }
    if (!pass) console.log("LLI resources", JSON.stringify({
      before: before.gpu, active: initial.gpu, after: after.gpu, calls: initial.drawCalls, triangles: initial.triangles,
      particles: initial.lli?.particles, materialsAdded: initial.materialCount-before.materialCount,
      geometriesAdded: initial.geometryCount-before.geometryCount,
    }));
  }
  expect(errors).toEqual([]);
});

for (const fallback of [false, true]) {
  test(`bilingual keyboard exploration with reduced motion, ${fallback ? "fallback" : "WebGL"}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await selectLli(page, fallback);
    await enter(page, fallback);
    const panel = root(page);
    if (fallback) await expect(page.locator("canvas")).toHaveCount(0);
    const camera = fallback ? undefined : (await rest(page)).lli?.camera;
    for (const locale of ["th", "en"] as const) {
      await panel.locator(`[data-lli-locale="${locale}"]`).click();
      await expect(panel).toHaveAttribute("lang", locale);
      await expect(panel.locator(".lli-definition p")).toHaveText(LLI_COPY[locale].definition);
      for (const domain of DOMAINS) {
        const star = panel.getByRole("button", { name: domain[locale][0], exact: true });
        await star.press("Space");
        await expect(star).toHaveAttribute("aria-pressed", "true");
        await expect(panel.locator(".lli-selection p:first-of-type")).toHaveText(domain[locale][1]);
      }
      await panel.locator('[data-lli-star="human"]').press("Enter");
      await expect(panel.locator(".lli-selection p:first-of-type")).toHaveText(LLI_COPY[locale].choice);
      if (!fallback) expect((await rest(page)).lli?.camera).toEqual(camera);
      await panel.locator('[data-lli="overview"]').click();
      await expect(panel.locator(".lli-definition")).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(visit(page)).toBeFocused();
  });
}

test("context loss keeps the selected reading and restores the projected map", async ({ page }) => {
  await selectLli(page);
  await enter(page);
  await root(page).locator('[data-lli-star="engineering"]').click();
  const canvas = page.locator("canvas.story-canvas");
  const supported = await canvas.evaluate(element => {
    const ext = (element as HTMLCanvasElement).getContext("webgl2")?.getExtension("WEBGL_lose_context");
    if (!ext) return false;
    element.addEventListener("lli-restore", () => ext.restoreContext(), { once: true });
    ext.loseContext();
    return true;
  });
  test.skip(!supported, "WEBGL_lose_context unavailable");
  await expect(root(page)).toHaveAttribute("data-renderer", "fallback");
  await expect(root(page).locator(".lli-selection p:first-of-type")).toHaveText("AI assists. Humans direct.");
  await canvas.dispatchEvent("lli-restore");
  await expect(root(page)).toHaveAttribute("data-renderer", "webgl");
  expect((await rest(page)).lli?.selected).toBe("engineering");
});

test("Gateway is idle and only one activation can expand; Return cancels and re-entry resets", async ({ page }) => {
  await selectLli(page);
  const before = await rest(page);
  await visit(page).click();
  const panel = root(page);
  await expect(panel).toHaveAttribute("data-renderer", "webgl");
  const gateway = await rest(page);
  await page.waitForTimeout(850);
  await expect(panel).toHaveAttribute("data-lli-phase", "gateway");
  expect((await inspect(page)).renderCount).toBe(gateway.renderCount);
  expect(gateway.lli?.core).toBe(true);
  await panel.locator('[data-lli="enter"]').evaluate(button => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
    (button.closest(".lli-destination")!.querySelector('[data-lli="core"]') as HTMLButtonElement).click();
  });
  await expect(panel).toHaveAttribute("data-lli-phase", "expanding");
  await page.setViewportSize({ width: 844, height: 390 });
  await panel.locator('[data-lli-locale="th"]').click();
  await expect(panel).toHaveAttribute("data-lli-phase", "expanding");
  await expect.poll(async () => (await inspect(page)).drawCalls).toBe(5);
  const during = await inspect(page);
  console.log("LLI Gateway and expansion", JSON.stringify({
    gateway: { gpu: gateway.gpu, calls: gateway.drawCalls, materials: gateway.materialCount },
    expansion: { gpu: during.gpu, calls: during.drawCalls, materials: during.materialCount },
    before: { gpu: before.gpu, materials: before.materialCount },
  }));
  await panel.locator('[data-lli="return"]').click();
  await expect(visit(page)).toBeFocused();
  expect((await rest(page)).gpu).toEqual(before.gpu);
  await visit(page).click();
  await expect(panel).toHaveAttribute("data-lli-phase", "gateway");
  await expect(panel).toHaveAttribute("lang", "th");
  await page.keyboard.press("Escape");
  await expect(visit(page)).toBeFocused();
});

test("manual orbit takes over focus, makes a full turn, and honors zoom and elevation limits", async ({ page }) => {
  await selectLli(page);
  await enter(page);
  const map = root(page).locator(".lli-map");
  const star = map.locator('[data-lli-star="research"]');
  const starBounds = (await star.boundingBox())!;
  const bounds = (await map.boundingBox())!;
  await page.mouse.move(starBounds.x + starBounds.width/2, starBounds.y + 18);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width*.6, bounds.y + bounds.height*.56, { steps: 8 });
  await page.mouse.up();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  expect((await rest(page)).lli?.manual).toBe(true);
  const renderCount = (await inspect(page)).renderCount;
  await page.waitForTimeout(250);
  expect((await inspect(page)).renderCount).toBe(renderCount);

  await map.press("Home");
  await rest(page);
  const original = (await inspect(page)).lli!.orbit[0];
  for (let i = 0; i < 40; i++) await map.press("ArrowRight");
  expect((await rest(page)).lli!.orbit[0]-original).toBeGreaterThan(2*Math.PI);
  for (let i = 0; i < 12; i++) await map.press("ArrowUp");
  for (let i = 0; i < 12; i++) await map.press("+");
  expect((await rest(page)).lli!.orbit.slice(1)).toEqual([.88, 11]);
  for (let i = 0; i < 12; i++) await map.press("-");
  expect((await rest(page)).lli!.orbit[2]).toBe(24);
  await map.press("Home");
  expect((await rest(page)).lli!.orbit).toEqual([0, 0, 15]);

  await star.press("Space");
  await expect(root(page).locator(".lli-selection p:first-of-type")).toHaveText("Distinguish evidence from interpretation.");
  await expect(star).toHaveCSS("outline-color", "rgb(199, 239, 255)");
  await map.press("ArrowLeft");
  const manual = await rest(page);
  expect(manual.lli?.manual).toBe(true);
  expect(manual.lli?.selected).toBe("research");
  await page.keyboard.press("Escape");
  await expect(root(page).locator(".lli-definition")).toBeVisible();
  expect((await rest(page)).lli?.orbit).toEqual([0, 0, 15]);
});

test("touch drag and pinch orbit without selecting a domain", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  try {
    await context.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
    const page = await context.newPage();
    await selectLli(page);
    await enter(page);
    const map = (await root(page).locator(".lli-map").boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const y = Math.round(map.y + map.height*.53);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...xs: number[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: xs.map((x,id) => ({ id, x, y })) });
    await touch("touchStart", 215);
    for (let i = 1; i <= 7; i++) await touch("touchMove", 215-10*i);
    await touch("touchEnd");
    expect((await rest(page)).lli!.orbit[0]).toBeGreaterThan(.45);
    await touch("touchStart", 160, 230);
    for (let i = 1; i <= 7; i++) await touch("touchMove", 160-5*i, 230+5*i);
    await touch("touchEnd");
    expect((await rest(page)).lli!.orbit[2]).toBeLessThan(14);
    await expect(root(page).locator(".lli-selection")).toBeHidden();
    await root(page).locator('[data-lli="overview"]').tap();
    expect((await rest(page)).lli!.orbit).toEqual([0,0,15]);
  } finally {
    await context.close();
  }
});
