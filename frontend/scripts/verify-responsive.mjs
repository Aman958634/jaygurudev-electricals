import { chromium } from "@playwright/test";

const baseUrl = process.argv[2] || "http://127.0.0.1:4174/";
const executablePath = process.env.BROWSER_EXECUTABLE_PATH;
const widths = [320, 375, 390, 414, 768, 1024, 1366, 1920];
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

try {
  const results = [];
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
    results.push(await page.evaluate(() => {
      const actions = [...document.querySelectorAll(".hero-actions .button")];
      const dock = document.querySelector(".mobile-contact-dock");
      return {
        width: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        searchVisible: Boolean(document.querySelector(".nav-search")),
        mobileDockVisible: Boolean(dock) && getComputedStyle(dock).display !== "none",
        heroActionCount: actions.length,
        mobileActionsVertical: window.innerWidth > 640 || (actions.length === 3 && new Set(actions.map((action) => Math.round(action.getBoundingClientRect().top))).size === 3),
      };
    }));
    await page.close();
  }
  const interactionPage = await browser.newPage({ viewport: { width: 390, height: 900 } });
  await interactionPage.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await interactionPage.locator(".menu-toggle").click();
  const mobileNavigationWorks = await interactionPage.locator(".mobile-menu").isVisible();
  const callHref = await interactionPage.locator(".mobile-contact-dock a").first().getAttribute("href");
  const whatsappHref = await interactionPage.locator(".mobile-contact-dock a").nth(1).getAttribute("href");
  await interactionPage.locator(".nav-search input").fill("fan");
  await interactionPage.locator(".nav-search input").press("Enter");
  await interactionPage.waitForURL(/\/products\?search=fan/i, { timeout: 10_000 });
  const interactions = { mobileNavigationWorks, searchWorks: /\/products\?search=fan/i.test(interactionPage.url()), callWorks: /^tel:/.test(callHref || ""), whatsappWorks: /^https:\/\/(?:wa\.me|api\.whatsapp\.com)\//.test(whatsappHref || "") };
  await interactionPage.close();
  console.log(JSON.stringify({ viewports: results, interactions }));
  if (results.some((result) => result.overflow || !result.searchVisible || result.heroActionCount !== 3 || !result.mobileActionsVertical || ((result.width <= 640) !== result.mobileDockVisible)) || Object.values(interactions).some((value) => !value)) process.exitCode = 1;
} finally {
  await browser.close();
}
