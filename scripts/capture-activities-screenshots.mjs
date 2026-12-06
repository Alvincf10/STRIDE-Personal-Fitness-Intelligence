/**
 * Capture Activities overview + detail screenshots + overflow checks.
 * APP_URL=http://127.0.0.1:3000 node scripts/capture-activities-screenshots.mjs
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "docs", "images", "phase3-activities", "after");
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

async function firstActivityHref(page) {
  const links = page.locator('a[href^="/activities/"]');
  const count = await links.count();
  for (let i = 0; i < count; i++) {
    const href = await links.nth(i).getAttribute("href");
    // Mongo ObjectId — exclude /activities/compare
    if (href && /^\/activities\/[a-f0-9]{24}$/i.test(href)) return href;
  }
  return null;
}

const viewports = [
  ["overview-desktop-1280", { width: 1280, height: 800 }, true],
  ["overview-tablet-1024", { width: 1024, height: 768 }, false],
  ["overview-tablet-768", { width: 768, height: 1024 }, false],
  ["overview-mobile-390", { width: 390, height: 844 }, true],
  ["overview-mobile-375", { width: 375, height: 812 }, false],
];

const browser = await chromium.launch({ headless: true });
const reports = [];
try {
  for (const [name, viewport, withDetail] of viewports) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${baseURL}/activities`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: /Aktivitas Saya|My Activities/ }).waitFor({
      timeout: 20_000,
    });
    await page.waitForTimeout(1500);
    const overflow = await overflowReport(page);
    await page.screenshot({
      path: join(outDir, `${name}.png`),
      fullPage: false,
    });
    console.log(`wrote ${name}`, JSON.stringify(overflow));
    reports.push({ name, viewport, overflow });

    if (withDetail) {
      const href = await firstActivityHref(page);
      if (href) {
        await page.goto(`${baseURL}${href}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(3500);
        const detailName = name.replace("overview", "detail");
        const detailOverflow = await overflowReport(page);
        await page.screenshot({
          path: join(outDir, `${detailName}.png`),
          fullPage: false,
        });
        console.log(`wrote ${detailName}`, JSON.stringify(detailOverflow));
        reports.push({ name: detailName, viewport, overflow: detailOverflow });
      } else {
        console.log("no activity for detail", name);
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}

writeFileSync(
  join(outDir, "overflow-report.json"),
  JSON.stringify(reports, null, 2)
);
const failed = reports.filter((r) => r.overflow.overflowX);
if (failed.length) {
  console.error(
    "Horizontal overflow:",
    failed.map((f) => f.name)
  );
  process.exitCode = 1;
} else {
  console.log("No horizontal overflow on Activities viewports.");
}
