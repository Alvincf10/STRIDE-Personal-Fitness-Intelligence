/**
 * Capture responsive app-shell screenshots + overflow checks after login.
 * Usage: APP_URL=http://127.0.0.1:3000 node scripts/capture-shell-screenshots.mjs
 */
import { chromium, devices } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "docs", "images", "phase1-shell");
mkdirSync(outDir, { recursive: true });

const baseURL = process.env.APP_URL || "http://127.0.0.1:3000";

async function signIn(page) {
  await page.goto(`${baseURL}/login`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /Selamat datang/ }).waitFor({
    timeout: 30_000,
  });
  await page.locator('input[autocomplete="username"]').fill(
    process.env.APP_USERNAME || "owner"
  );
  await page.locator('input[autocomplete="current-password"]').fill(
    process.env.APP_PASSWORD || "change-me"
  );
  await page.getByRole("button", { name: "Masuk ke dasbor" }).click();
  await page.waitForURL(/\/home/, { timeout: 30_000 });
}

async function overflowReport(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const main = document.querySelector("main");
    return {
      documentScrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      bodyScrollWidth: body.scrollWidth,
      mainScrollWidth: main?.scrollWidth ?? null,
      mainClientWidth: main?.clientWidth ?? null,
      overflowX:
        doc.scrollWidth > doc.clientWidth + 1 ||
        body.scrollWidth > body.clientWidth + 1,
    };
  });
}

async function capture(browser, name, viewport) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await signIn(page);
  await page.waitForTimeout(1000);
  const overflow = await overflowReport(page);
  const path = join(outDir, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  console.log(`wrote ${path}`);
  console.log(`overflow ${name}`, JSON.stringify(overflow));
  await context.close();
  return { name, viewport, overflow };
}

const browser = await chromium.launch({ headless: true });
const reports = [];
try {
  reports.push(
    await capture(browser, "desktop-1280", { width: 1280, height: 800 })
  );
  reports.push(
    await capture(browser, "tablet-landscape-1024", {
      width: 1024,
      height: 768,
    })
  );
  reports.push(
    await capture(browser, "tablet-768", { width: 768, height: 1024 })
  );
  reports.push(
    await capture(browser, "mobile-390", { width: 390, height: 844 })
  );

  const mobile = await browser.newContext({
    ...devices["Pixel 5"],
  });
  const page = await mobile.newPage();
  await signIn(page);
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /Lainnya|More/ }).click();
  await page.getByRole("dialog").waitFor({ state: "visible" });
  const morePath = join(outDir, "mobile-more-sheet.png");
  await page.screenshot({ path: morePath, fullPage: false });
  console.log(`wrote ${morePath}`);
  await mobile.close();
} finally {
  await browser.close();
}

const summaryPath = join(outDir, "overflow-report.json");
writeFileSync(summaryPath, JSON.stringify(reports, null, 2));
console.log(`wrote ${summaryPath}`);
const failed = reports.filter((r) => r.overflow.overflowX);
if (failed.length) {
  console.error("Horizontal overflow detected:", failed.map((f) => f.name));
  process.exitCode = 1;
} else {
  console.log("No horizontal overflow on captured viewports.");
}
