/**
 * Phase 6 AI Coach after screenshots + overflow.
 * APP_URL=http://127.0.0.1:3000 node scripts/capture-phase6-ai-coach.mjs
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
  "phase6-ai-coach",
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
    const main = document.querySelector("main");
    const scrollHeight = Math.max(
      doc.scrollHeight,
      body.scrollHeight,
      main?.scrollHeight || 0
    );
    return {
      documentScrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      scrollHeight,
      viewportHeight: window.innerHeight,
      screens: scrollHeight / window.innerHeight,
      overflowX:
        doc.scrollWidth > doc.clientWidth + 1 ||
        body.scrollWidth > body.clientWidth + 1,
    };
  });
}

const shots = [
  ["ai-coach-desktop-1280", { width: 1280, height: 800 }],
  ["ai-coach-tablet-1024", { width: 1024, height: 768 }],
  ["ai-coach-tablet-768", { width: 768, height: 1024 }],
  ["ai-coach-mobile-390", { width: 390, height: 844 }],
  ["ai-coach-mobile-375", { width: 375, height: 812 }],
];

const browser = await chromium.launch({ headless: true });
const reports = [];

try {
  for (const [name, viewport] of shots) {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${baseURL}/ai-coach`, { waitUntil: "networkidle" });
    await page
      .getByRole("heading", {
        level: 1,
        name: /^(Tanyakan data lari Anda|Ask your running data)$/,
      })
      .waitFor({ timeout: 25_000 });
    await page.waitForTimeout(1600);
    const overflow = await overflowReport(page);
    await page.screenshot({
      path: join(outDir, `${name}.png`),
      fullPage: false,
    });
    console.log("wrote", name, JSON.stringify(overflow));
    reports.push({ name, viewport, overflow });
    await context.close();
  }
  writeFileSync(
    join(outDir, "overflow-report.json"),
    JSON.stringify(reports, null, 2)
  );
} finally {
  await browser.close();
}
