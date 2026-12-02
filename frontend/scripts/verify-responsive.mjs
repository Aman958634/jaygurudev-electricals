import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const baseUrl = process.argv[2] || "http://127.0.0.1:4174/";
const executablePath = process.env.BROWSER_EXECUTABLE_PATH;
const screenshotDirectory = process.env.RESPONSIVE_SCREENSHOT_DIR;
const widths = [320, 375, 390, 414, 768, 1024, 1366, 1920];
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

try {
  if (process.env.ONLY_WHOLESALE_SCREENSHOT === "true") {
    if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
    const checks = [];
    for (const [label, width] of [["mobile", 390], ["desktop", 1366]]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
      const check = await page.evaluate(() => {
        const wrap = document.querySelector(".wholesale-wrap");
        const actions = [...document.querySelectorAll(".wholesale-actions .button")];
        const rect = wrap?.getBoundingClientRect();
        return {
          width: window.innerWidth,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          fullBleed: Boolean(rect) && Math.abs(rect.left) < 1 && Math.abs(rect.right - window.innerWidth) < 1,
          buttonStyles: actions.map((action) => ({ background: getComputedStyle(action).backgroundColor, color: getComputedStyle(action).color, width: action.getBoundingClientRect().width })),
        };
      });
      if (screenshotDirectory) await page.locator(".wholesale-wrap").screenshot({ path: path.join(screenshotDirectory, `wholesale-${label}.png`) });
      checks.push(check);
      await page.close();
    }
    console.log(JSON.stringify({ wholesale: checks }));
    const invalid = checks.some((check) => check.overflow || !check.fullBleed || check.buttonStyles.length !== 3
      || check.buttonStyles[0].background !== "rgb(255, 201, 40)"
      || check.buttonStyles[1].background !== "rgb(18, 140, 75)"
      || check.buttonStyles[2].background !== "rgb(255, 255, 255)"
      || (check.width > 900 && check.buttonStyles.some((button) => button.width >= check.width * .45)));
    await browser.close();
    process.exit(invalid ? 1 : 0);
  }
  if (process.env.ONLY_PRODUCT_SCREENSHOT === "true") {
    if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
    const page = await browser.newPage({ viewport: { width: 1366, height: 1000 } });
    await page.goto(new URL("/products", baseUrl).href, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.locator(".product-card").first().waitFor({ state: "visible", timeout: 20_000 });
    const imageBackground = await page.locator(".product-card .product-image").first().evaluate((element) => getComputedStyle(element).backgroundColor);
    if (screenshotDirectory) await page.locator(".product-card").first().screenshot({ path: path.join(screenshotDirectory, "product-desktop.png") });
    console.log(JSON.stringify({ productCardCount: await page.locator(".product-card").count(), imageBackground }));
    await page.close();
    await browser.close();
    process.exit(0);
  }
  // Capture the catalogue before the broad homepage viewport sweep triggers
  // its many independent public API reads.
  if (screenshotDirectory) {
    await mkdir(screenshotDirectory, { recursive: true });
    const desktopProductPage = await browser.newPage({ viewport: { width: 1366, height: 1000 } });
    await desktopProductPage.goto(new URL("/products", baseUrl).href, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await desktopProductPage.locator(".product-card").first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
    const desktopProduct = desktopProductPage.locator(".product-card").first();
    if (await desktopProduct.count()) await desktopProduct.screenshot({ path: path.join(screenshotDirectory, "product-desktop.png") });
    await desktopProductPage.close();
  }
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

  const visualChecks = [];
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
  for (const [label, width] of [["mobile", 390], ["desktop", 1366]]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
    const check = await page.evaluate(() => {
      const rectanglesOverlap = (first, second) => !(first.right <= second.left || second.right <= first.left || first.bottom <= second.top || second.bottom <= first.top);
      const feedbackButtons = [...document.querySelectorAll(".feedback-actions .feedback-action")];
      const feedbackRects = feedbackButtons.map((button) => button.getBoundingClientRect());
      const feedbackValid = feedbackRects.length === 2 && !rectanglesOverlap(feedbackRects[0], feedbackRects[1])
        && (window.innerWidth > 640 ? Math.abs(feedbackRects[0].top - feedbackRects[1].top) < 2 : feedbackRects[1].top > feedbackRects[0].bottom);
      const contactHeading = document.querySelector(".contact-section .section-title h2");
      const contactHighlight = document.querySelector(".contact-section .section-title h2 span");
      const headingColor = contactHeading ? getComputedStyle(contactHeading).color : "";
      const highlightColor = contactHighlight ? getComputedStyle(contactHighlight).color : "";
      const wholesale = document.querySelector(".wholesale-wrap");
      const wholesaleActions = [...document.querySelectorAll(".wholesale-actions .button")];
      const wholesaleRect = wholesale?.getBoundingClientRect();
      const wholesaleFullBleed = Boolean(wholesaleRect) && Math.abs(wholesaleRect.left) < 1 && Math.abs(wholesaleRect.right - window.innerWidth) < 1;
      const wholesaleStyles = wholesaleActions.map((action) => ({
        background: getComputedStyle(action).backgroundColor,
        color: getComputedStyle(action).color,
        width: action.getBoundingClientRect().width,
      }));
      const wholesaleNaturalDesktopButtons = window.innerWidth <= 900 || wholesaleStyles.every((style) => style.width < window.innerWidth * .45);
      return { feedbackValid, headingColor, highlightColor, wholesaleFullBleed, wholesaleNaturalDesktopButtons, wholesaleStyles };
    });
    if (screenshotDirectory) {
      await page.locator(".feedback-card").screenshot({ path: path.join(screenshotDirectory, `feedback-${label}.png`) });
      await page.locator(".contact-section").screenshot({ path: path.join(screenshotDirectory, `contact-${label}.png`) });
      await page.locator(".wholesale-wrap").screenshot({ path: path.join(screenshotDirectory, `wholesale-${label}.png`) });
    }
    const productPage = await browser.newPage({ viewport: { width, height: 1000 } });
    await productPage.goto(new URL("/products", baseUrl).href, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await productPage.locator(".product-card").first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
    const productCheck = await productPage.evaluate(() => {
      const rectanglesOverlap = (first, second) => !(first.right <= second.left || second.right <= first.left || first.bottom <= second.top || second.bottom <= first.top);
      const productCardCount = document.querySelectorAll(".product-card").length;
      const image = document.querySelector(".product-card .product-image");
      const imageBackground = image ? getComputedStyle(image).backgroundColor : "";
      const metadata = [...document.querySelectorAll(".product-card .product-card-meta")];
      const metadataClear = metadata.every((meta) => {
        const children = [...meta.children].map((child) => child.getBoundingClientRect());
        return children.length < 2 || !rectanglesOverlap(children[0], children[1]);
      });
      const productError = document.querySelector(".products-page .resource-error")?.textContent?.trim() || "";
      return { productCardCount, imageBackground, metadataClear, productError };
    });
    if (screenshotDirectory) {
      const product = productPage.locator(".product-card").first();
      if (await product.count()) await product.screenshot({ path: path.join(screenshotDirectory, `product-${label}.png`) });
    }
    visualChecks.push({ width, ...check, ...productCheck });
    await page.close();
    await productPage.close();
  }
  console.log(JSON.stringify({ viewports: results, interactions, visualChecks }));
  const productChecks = visualChecks.filter((check) => check.productCardCount > 0);
  const visualFailure = visualChecks.some((check) => !check.feedbackValid || check.headingColor !== "rgb(255, 255, 255)" || check.highlightColor !== "rgb(255, 201, 40)"
    || !check.wholesaleFullBleed || !check.wholesaleNaturalDesktopButtons
    || check.wholesaleStyles.length !== 3
    || check.wholesaleStyles[0].background !== "rgb(255, 201, 40)"
    || check.wholesaleStyles[1].background !== "rgb(18, 140, 75)"
    || check.wholesaleStyles[2].background !== "rgb(255, 255, 255)")
    || productChecks.length < 1
    || productChecks.some((check) => check.imageBackground !== "rgb(255, 255, 255)" || !check.metadataClear);
  if (results.some((result) => result.overflow || !result.searchVisible || result.heroActionCount !== 3 || !result.mobileActionsVertical || ((result.width <= 640) !== result.mobileDockVisible)) || Object.values(interactions).some((value) => !value) || visualFailure) process.exitCode = 1;
} finally {
  await browser.close();
}
