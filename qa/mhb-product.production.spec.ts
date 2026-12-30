import { expect, test, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const app = "https://pnatlab.github.io/mindful-health-balance/";
const article = "https://medium.com/@peeranat.earth/mindful-health-balance-building-with-ai-without-making-users-depend-on-ai-6045b69c14b7";
const source = "https://github.com/pnatlab/mindful-health-balance";
const product = (page: Page) => page.locator(".mhb-product");
const landing = (page: Page) => page.locator('.entry-card [data-action="mhb-product"]');
const nav = (page: Page, name: string) => product(page).locator(`[data-global-nav="${name}"]`);
const visit = (page: Page) => page.locator('[data-ecosystem="visit-mhb"]');

async function start(page: Page, fallback = false) {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
}

test("MHB presents the real app, local data limits, and installation instructions in both languages", async ({ page }, info) => {
  const external: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).origin !== new URL(info.project.use.baseURL!).origin) external.push(request.url());
  });
  await start(page);
  const view = product(page);
  await landing(page).press("Enter");
  await expect(view.locator("h1")).toBeFocused();
  await expect(view.getByRole("link", {name: "Open App"})).toHaveAttribute("href", app);
  await expect(view.getByRole("link", {name: "Read on Medium"})).toHaveAttribute("href", article);
  await expect(view.getByRole("link", {name: "View on GitHub"})).toHaveAttribute("href", source);
  for (const link of await view.locator('a[target="_blank"]').all()) {
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(view).toContainText("No account required");
  await expect(view).toContainText("Import replaces");
  await expect(view).toContainText("not a medical device");
  await view.getByRole("button", { name: "Reflection" }).press("Space");
  await expect(view.locator("figure img")).toHaveAttribute("src", /reflection-en/);
  await view.locator('[data-mhb-locale="th"]').click();
  await expect(view.locator("figure img")).toHaveAttribute("src", /reflection-th/);
  await expect(view).toContainText("ไม่ต้องสมัครบัญชี");
  await expect(view).toContainText("แทนที่ Daily Log");
  await expect(view).toContainText("ไม่ใช่อุปกรณ์ทางการแพทย์");
  await view.getByRole("button", { name: "ภาพรวม" }).click();
  await expect(view.locator("figure img")).toHaveAttribute("src", /overview-th/);
  await view.locator('a[href="#mhb-install"]').click();
  await expect(view.locator("#mhb-install")).toBeFocused();
  await expect(view.getByText("Android · Chrome")).toBeInViewport();
  await view.locator('[data-copy="creator"]').click();
  await expect(page.locator(".creator-dialog")).toBeVisible();
  await page.locator('.creator-dialog [data-locale="en"]').click();
  await expect(page.locator(".creator-dialog")).toHaveAttribute("aria-label", "About the Creator");
  await page.keyboard.press("Escape");
  await expect(view.locator('[data-copy="creator"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(landing(page)).toBeFocused();
  await expect(view).toBeHidden();
  expect(external).toEqual([]);
});

for (const fallback of [false,true]) {
  test(`entry and return from both origins with ${fallback ? "no WebGL" : "WebGL"}`, async ({page}) => {
    await start(page, fallback);
    const trigger = fallback ? page.locator('.story-list [data-action="mhb-product"]') : landing(page);
    const node = page.locator(`${fallback ? ".ecosystem-list" : ".ecosystem-labels"} [data-ecosystem-node="mhb"]`);
    await trigger.click();
    await expect(product(page)).toBeVisible();
    await product(page).locator(".mhb-back").click();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await nav(page, "ecosystem").click();
    await expect(page.locator(".living-ecosystem")).toBeVisible();
    await node.click();
    await visit(page).click();
    await page.keyboard.press("Escape");
    await expect(visit(page)).toBeFocused();
    await expect(node).toHaveAttribute("aria-pressed", "true");
    await visit(page).click();
    await nav(page, "ecosystem").click();
    await expect(node).toHaveAttribute("aria-pressed", "true");
    await expect(visit(page)).toBeFocused();
    await visit(page).click();
    await nav(page, "home").click();
    await expect(trigger).toBeVisible();
    await expect(product(page)).toBeHidden();
    await expect(page.locator("canvas")).toHaveCount(fallback ? 0 : 1);
  });
}

test("responsive product page and Landing across five viewports", async ({page}, info) => {
  test.setTimeout(90000);
  await start(page);
  for (const [width, height] of [[1440,900],[1280,800],[390,844],[375,667],[844,390]]) {
    await page.setViewportSize({ width, height });
    for (const locale of ["en","th"]) {
      const name = `${width}x${height}-${locale}`;
      await page.locator(`.story-header [data-locale="${locale}"]`).click();
      await expect(landing(page)).toBeInViewport({ratio:1});
      await expect(page.locator('.entry-card [data-action="monday-story"]')).toBeInViewport({ratio:1});
      await page.screenshot({ path: info.outputPath(`landing-${name}.png`) });
      await landing(page).click();
      const view = product(page);
      await expect(view).toHaveAttribute("lang", locale);
      await expect(view.locator(".mhb-header")).toBeInViewport({ratio:1});
      await expect(view.locator(".mhb-actions a").first()).toBeInViewport({ratio:1});
      await expect(view.locator('[data-screen="today"]')).toHaveCSS("background-color", "rgb(238, 235, 255)");
      await view.locator("figure img").evaluate((img: HTMLImageElement) => img.decode());
      expect(await view.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.screenshot({path:info.outputPath(`product-${name}.png`)});
      await view.locator('[data-screen="overview"]').click();
      await view.locator('a[href="#mhb-install"]').click();
      await expect(view.locator(".mhb-header")).toBeInViewport({ratio:1});
      if (width === 390 || width === 1440) await page.screenshot({path:info.outputPath(`install-${name}.png`)});
      await view.locator(".mhb-footer").scrollIntoViewIfNeeded();
      await expect(nav(page, "home")).toBeInViewport({ratio:1});
      if (width === 390 || width === 1440) await page.screenshot({path:info.outputPath(`details-${name}.png`)});
      await nav(page, "home").click();
    }
  }
});
