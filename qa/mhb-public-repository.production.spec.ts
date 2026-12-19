import { expect, test, type Page } from "@playwright/test";
import { FOUNDATIONAL_SESSION_KEY } from "../src/ui/foundationalOpeningModel";

const destination = "https://github.com/pnatlab/mindful-health-balance";
const section = (page: Page) => page.locator(".mhb-public-project");

async function enterMhb(page: Page, fallback = false): Promise<void> {
  await page.addInitScript(key => sessionStorage.setItem(key, "seen"), FOUNDATIONAL_SESSION_KEY);
  await page.goto(fallback ? "./?forceNoWebgl=1" : "./");
  await page.locator(`${fallback ? ".story-list" : ".entry-card"} [data-action="living-ecosystem"]`).click();
  await page.locator(`${fallback ? ".ecosystem-list" : ".ecosystem-labels"} [data-ecosystem-node="mhb"]`).click();
  await expect(page.locator(".ecosystem-detail")).toHaveAttribute("data-product", "mhb");
}

test("MHB public repository section is localized, keyboard reachable, and responsive", async ({ page }, info) => {
  const outsideRequests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).origin !== new URL(info.project.use.baseURL as string).origin) outsideRequests.push(request.url());
  });
  await enterMhb(page);

  const project = section(page);
  await expect(project).toBeVisible();
  await expect(project.locator("h3")).toHaveText("Explore the Project");
  await expect(project.locator(".mhb-public-project__description")).toHaveText("A local-first research prototype for user-owned, AI-readable self-reflection data.");
  const link = project.locator(".mhb-public-project__link");
  await expect(project.getByRole("link", { name: "View on GitHub" })).toBeVisible();
  await expect(link).toHaveAttribute("href", destination);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(project.locator(".mhb-public-project__supporting")).toHaveText("Public Repository · Research Prototype");
  await link.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(link).toBeFocused();
  expect(await link.evaluate(element => element.matches(":focus-visible"))).toBe(true);
  await page.screenshot({ path: info.outputPath("mhb-public-repository-desktop-1440x900-en.png") });

  await page.getByRole("button", { name: "ภาษาไทย" }).click();
  await expect(project.locator("h3")).toHaveText("สำรวจโปรเจกต์");
  await expect(project.locator(".mhb-public-project__description")).toHaveText("ต้นแบบงานวิจัยแบบ Local-first สำหรับข้อมูลสะท้อนตนเองที่ผู้ใช้เป็นเจ้าของและ AI สามารถอ่านได้");
  await expect(project.getByRole("link", { name: "ดูโปรเจกต์บน GitHub" })).toBeVisible();
  await expect(project.locator(".mhb-public-project__supporting")).toHaveText("Repository สาธารณะ · ต้นแบบงานวิจัย");
  await page.screenshot({ path: info.outputPath("mhb-public-repository-desktop-1440x900-th.png") });

  for (const [width, height] of [[390, 844], [375, 667], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const mhbNode = page.locator('.ecosystem-labels [data-ecosystem-node="mhb"]');
    await expect(mhbNode).toHaveAttribute("aria-pressed", "true");
    const detail = page.locator(".ecosystem-detail");
    const supporting = project.locator(".mhb-public-project__supporting");
    if (width === 390) await page.screenshot({ path: info.outputPath("mhb-public-repository-390x844-th-top.png") });
    await supporting.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport({ ratio: 1 });
    await expect(supporting).toBeInViewport();
    expect(await detail.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath(`mhb-public-repository-${width}x${height}-th.png`) });
  }

  await page.getByRole("button", { name: "ดูระบบนิเวศทั้งหมด" }).click();
  await page.locator('.ecosystem-labels [data-ecosystem-node="mindhome"]').click();
  await expect(page.locator(".ecosystem-detail")).toHaveAttribute("data-product", "mindhome");
  await expect(project).toBeHidden();
  expect(outsideRequests).toEqual([]);
});

test("MHB public repository remains available in the no-WebGL ecosystem list", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterMhb(page, true);
  const project = section(page);
  await expect(project).toBeVisible();
  await expect(project.getByRole("link", { name: "View on GitHub" })).toHaveAttribute("href", destination);
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("mhb-public-repository-fallback-390x844.png") });
});
