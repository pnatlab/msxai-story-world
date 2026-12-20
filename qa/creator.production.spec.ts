import { expect, test, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const email = "peeranat.earth@gmail.com";
const medium = "https://medium.com/@peeranat.earth";
const trigger = (page: Page) => page.locator('[data-action="show-creator"]');
const dialog = (page: Page) => page.locator(".creator-dialog");

async function enter(page: Page, fallback = false): Promise<void> {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
}

test("creator introduction preserves focus, locale switching, contact links, and About / Meaning", async ({ page }, info) => {
  const externalRequests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).origin !== new URL(info.project.use.baseURL as string).origin) externalRequests.push(request.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (value: string) => { (window as Window & { __creatorCopied?: string }).__creatorCopied = value; } },
    });
  });
  await enter(page);
  await expect(trigger(page)).toBeVisible();
  await page.screenshot({ path: info.outputPath("creator-navigation-desktop-1440x900.png") });
  await trigger(page).click();

  const panel = dialog(page);
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("aria-label", "About the Creator");
  await expect(panel.locator("h2")).toHaveText("pnat");
  await expect(panel.locator("[data-creator-copy='name']")).toHaveText("Peeranat Muangsamrit");
  await expect(panel.locator("[data-creator-copy='role']")).toHaveText("Creator & System Designer of MSxAI");
  const mediumLink = panel.getByRole("link", { name: "Read on Medium ↗" });
  await expect(mediumLink).toHaveAttribute("href", medium);
  await expect(mediumLink).toHaveAttribute("target", "_blank");
  await expect(mediumLink).toHaveAttribute("rel", "noopener noreferrer");
  const emailLink = panel.getByRole("link", { name: email });
  await expect(emailLink).toHaveAttribute("href", `mailto:${email}`);
  await expect(emailLink).toBeVisible();
  await page.screenshot({ path: info.outputPath("creator-desktop-1440x900-en.png") });

  await panel.getByRole("button", { name: "ภาษาไทย" }).click();
  await expect(panel).toHaveAttribute("aria-label", "เกี่ยวกับผู้สร้าง");
  await expect(panel.locator("[data-creator-copy='eyebrow']")).toHaveText("MSxAI / มนุษย์ผู้อยู่เบื้องหลังระบบ");
  await expect(panel.locator("[data-creator-copy='role']")).toHaveText("ผู้สร้างและผู้ออกแบบระบบ MSxAI");
  await expect(panel.locator("[data-creator-copy='statement']")).toHaveText("ผมพัฒนาเครื่องมือ AI ที่ช่วยให้ผู้คนสามารถทบทวน ทำความเข้าใจ และตัดสินใจด้วยตนเอง");
  await expect(panel.getByRole("link", { name: "อ่านบทความบน Medium ↗" })).toBeVisible();
  await panel.getByRole("button", { name: "คัดลอกที่อยู่อีเมล" }).click();
  await expect(panel.getByRole("status")).toHaveText("คัดลอกอีเมลแล้ว");
  expect(await page.evaluate(() => (window as Window & { __creatorCopied?: string }).__creatorCopied)).toBe(email);
  await page.screenshot({ path: info.outputPath("creator-desktop-1440x900-th.png") });

  const englishLocale = panel.getByRole("button", { name: "English" });
  await englishLocale.click();
  await expect(panel).toHaveAttribute("aria-label", "About the Creator");
  await expect(panel.locator("[data-creator-copy='principle']")).toHaveText("Preserve meaningful human agency with the minimum necessary human burden.");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger(page)).toBeFocused();

  await trigger(page).click();
  await panel.getByRole("button", { name: "Close creator introduction" }).click();
  await expect(panel).toBeHidden();
  await expect(trigger(page)).toBeFocused();

  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("clipboard unavailable"); } } });
  });
  await trigger(page).click();
  await panel.getByRole("button", { name: "Copy email address" }).click();
  await expect(panel.getByRole("status")).toHaveText("Copy unavailable. Select the email address to copy it.");
  await expect(panel.getByRole("link", { name: email })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "About / Meaning" }).click();
  await expect(page.getByRole("dialog", { name: "About / Meaning" })).toBeVisible();
  await page.getByRole("button", { name: "Close About" }).click();
  await expect(page.getByRole("dialog", { name: "About / Meaning" })).toBeHidden();
  expect(externalRequests).toEqual([]);
});

test("creator panel fits desktop, mobile, short landscape, and no-WebGL fallback", async ({ page }, info) => {
  await enter(page);
  for (const [width, height] of [[1280, 800], [390, 844], [375, 667], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const headerBounds = await page.locator(".story-header").evaluate(header => {
      const controls = [...header.querySelectorAll<HTMLElement>(".wordmark, .story-header__actions")].map(element => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      });
      return controls;
    });
    expect(headerBounds.every(rect => rect.left >= 0 && rect.right <= width)).toBe(true);
    expect(headerBounds[0].right <= headerBounds[1].left || headerBounds[0].bottom <= headerBounds[1].top || headerBounds[1].bottom <= headerBounds[0].top).toBe(true);
    await trigger(page).click();
    const panel = dialog(page);
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "ภาษาไทย" }).click();
    const metrics = await panel.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { width: element.clientWidth, scrollWidth: element.scrollWidth, left: rect.left, right: rect.right, height: element.clientHeight, scrollHeight: element.scrollHeight };
    });
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);
    expect(metrics.left).toBeGreaterThanOrEqual(0);
    expect(metrics.right).toBeLessThanOrEqual(width);
    await expect(panel.getByRole("button", { name: "ปิดข้อมูลผู้สร้าง" })).toBeInViewport();
    await expect(panel.getByRole("link", { name: email })).toHaveAttribute("href", `mailto:${email}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath(`creator-${width}x${height}-th.png`) });
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, true);
  await expect(page.locator("canvas")).toHaveCount(0);
  await trigger(page).click();
  await expect(dialog(page).getByText("Creator & System Designer of MSxAI")).toBeVisible();
  await page.screenshot({ path: info.outputPath("creator-fallback-390x844-en.png") });
  await expect(page.getByRole("link", { name: "Read on Medium ↗" })).toHaveAttribute("href", medium);
  await page.keyboard.press("Escape");
  await page.locator(".story-list [data-action='living-ecosystem']").click();
  const mhbNode = page.locator('.ecosystem-list [data-ecosystem-node="mhb"]');
  await mhbNode.click();
  await expect(mhbNode).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('.ecosystem-detail[data-product="mhb"]')).toBeVisible();
  await trigger(page).click();
  await page.keyboard.press("Escape");
  await expect(mhbNode).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('.ecosystem-detail[data-product="mhb"]')).toBeVisible();
});
