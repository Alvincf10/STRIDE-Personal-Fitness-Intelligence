/**
 * Phase 3.1 — overview card layout + real detail + compare results.
 * APP_URL=http://127.0.0.1:3000 node scripts/capture-activities-phase31.mjs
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
  "phase3-activities",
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

async function firstActivityHref(page) {
  const links = page.locator('a[href^="/activities/"]');
  const count = await links.count();
  for (let i = 0; i < count; i++) {
    const href = await links.nth(i).getAttribute("href");
    if (href && /^\/activities\/[a-f0-9]{24}$/i.test(href)) return href;
  }
  return null;
}

const browser = await chromium.launch({ headless: true });
const reports = [];

try {
  const overviewViewports = [
    ["overview-desktop-1280", { width: 1280, height: 800 }],
    ["overview-tablet-1024", { width: 1024, height: 768 }],
    ["overview-tablet-768", { width: 768, height: 1024 }],
    ["overview-mobile-390", { width: 390, height: 844 }],
    ["overview-mobile-375", { width: 375, height: 812 }],
  ];

  for (const [name, viewport] of overviewViewports) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${baseURL}/activities`, { waitUntil: "networkidle" });
    await page
      .getByRole("heading", { name: /Aktivitas Saya|My Activities/ })
      .waitFor({ timeout: 20_000 });
    await page.waitForTimeout(1200);
    // Scroll so activity card 2×2 metrics are in view (not only the filter panel).
    const card = page.locator('a[href^="/activities/"]').filter({
      has: page.getByText(/Buka aktivitas|Open activity/i),
    }).first();
    if (await card.count()) {
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
    }
    const overflow = await overflowReport(page);
    await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: false });
    console.log("wrote", name, JSON.stringify(overflow));
    reports.push({ name, viewport, overflow });
    await context.close();
  }

  // Real activity detail
  for (const [name, viewport] of [
    ["detail-desktop-1280", { width: 1280, height: 800 }],
    ["detail-mobile-390", { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${baseURL}/activities`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);
    const href = await firstActivityHref(page);
    if (!href) throw new Error("No activity detail link found");
    await page.goto(`${baseURL}${href}`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 20_000 });
    // Prefer map / metrics visible
    await page.waitForTimeout(4000);
    const url = page.url();
    if (/\/compare/.test(url)) throw new Error(`Detail capture hit compare: ${url}`);
    if (!/\/activities\/[a-f0-9]{24}/i.test(url)) {
      throw new Error(`Unexpected detail URL: ${url}`);
    }
    const overflow = await overflowReport(page);
    await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: false });
    console.log("wrote", name, url, JSON.stringify(overflow));
    reports.push({ name, viewport, overflow, url });
    await context.close();
  }

  // Comparison RESULTS (after Bandingkan)
  for (const [name, viewport] of [
    ["compare-result-desktop-1280", { width: 1280, height: 800 }],
    ["compare-result-mobile-390", { width: 390, height: 844 }],
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${baseURL}/activities/compare`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    const selects = page.locator("select");
    const selectCount = await selects.count();
    if (selectCount < 2) throw new Error("Compare selectors missing");
    // Ensure two different activities if possible
    const options = await selects.nth(0).locator("option").all();
    if (options.length >= 2) {
      const a = await options[0].getAttribute("value");
      const b = await options[1].getAttribute("value");
      await selects.nth(0).selectOption(a);
      await selects.nth(1).selectOption(b);
    }
    await page.getByRole("button", { name: /Bandingkan|Compare/ }).click();
    // Wait for result panel (Selisih / side cards)
    await page
      .getByText(/Selisih|Delta|sampel|samples|Decoupling|Decoupling:/i)
      .first()
      .waitFor({ timeout: 30_000 });
    // Scroll to show side-by-side results + delta section when present
    const delta = page.getByText(/Selisih \(B|Difference/i).first();
    if (await delta.count()) {
      await delta.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
    } else {
      await page.waitForTimeout(1000);
    }
    const overflow = await overflowReport(page);
    await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: false });
    console.log("wrote", name, JSON.stringify(overflow));
    reports.push({ name, viewport, overflow });
    await context.close();
  }
} finally {
  await browser.close();
}

writeFileSync(
  join(outDir, "overflow-report-phase31.json"),
  JSON.stringify(reports, null, 2)
);
const failed = reports.filter((r) => r.overflow.overflowX);
if (failed.length) {
  console.error("Horizontal overflow:", failed.map((f) => f.name));
  process.exitCode = 1;
} else {
  console.log("No horizontal overflow on Phase 3.1 captures.");
}
