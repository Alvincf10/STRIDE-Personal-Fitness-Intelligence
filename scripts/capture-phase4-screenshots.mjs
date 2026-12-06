/**
 * Phase 4 — Performance & Recovery screenshots + overflow.
 * APP_URL=http://127.0.0.1:3000 node scripts/capture-phase4-screenshots.mjs
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(
  __dirname,
  "..",
  "docs",
  "images",
  "phase4-perf-recovery",
  "after"
);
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
    return {
      documentScrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      bodyScrollWidth: body.scrollWidth,
      overflowX:
        doc.scrollWidth > doc.clientWidth + 1 ||
        body.scrollWidth > body.clientWidth + 1,
    };
  });
}

const shots = [
  ["performance-desktop-1280", { width: 1280, height: 800 }, "/performance"],
  ["performance-tablet-1024", { width: 1024, height: 768 }, "/performance"],
  ["performance-tablet-768", { width: 768, height: 1024 }, "/performance"],
  ["performance-mobile-390", { width: 390, height: 844 }, "/performance"],
  ["performance-mobile-375", { width: 375, height: 812 }, "/performance"],
  ["recovery-desktop-1280", { width: 1280, height: 800 }, "/recovery"],
  ["recovery-tablet-1024", { width: 1024, height: 768 }, "/recovery"],
  ["recovery-tablet-768", { width: 768, height: 1024 }, "/recovery"],
  ["recovery-mobile-390", { width: 390, height: 844 }, "/recovery"],
  ["recovery-mobile-375", { width: 375, height: 812 }, "/recovery"],
];

const browser = await chromium.launch({ headless: true });
const reports = [];
try {
  for (const [name, viewport, path] of shots) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${baseURL}${path}`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 25_000 });
    await page.waitForTimeout(2000);
    const overflow = await overflowReport(page);
    await page.screenshot({
      path: join(outDir, `${name}.png`),
      fullPage: false,
    });
    console.log("wrote", name, JSON.stringify(overflow));
    reports.push({ name, viewport, overflow });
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
  console.error("Horizontal overflow:", failed.map((f) => f.name));
  process.exitCode = 1;
} else {
  console.log("No horizontal overflow on Phase 4 viewports.");
}
