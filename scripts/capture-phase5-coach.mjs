/**
 * Phase 5 Coach screenshots + overflow.
 * APP_URL=http://127.0.0.1:3000 node scripts/capture-phase5-coach.mjs
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "docs", "images", "phase5-coach", "after");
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

const browser = await chromium.launch({ headless: true });
const reports = [];

try {
  const overviewShots = [
    ["coach-desktop-1280", { width: 1280, height: 800 }],
    ["coach-tablet-1024", { width: 1024, height: 768 }],
    ["coach-tablet-768", { width: 768, height: 1024 }],
    ["coach-mobile-390", { width: 390, height: 844 }],
    ["coach-mobile-375", { width: 375, height: 812 }],
  ];

  for (const [name, viewport] of overviewShots) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await signIn(page);
    await page.goto(`${baseURL}/coach`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1, name: /^Coach$/ }).waitFor({
      timeout: 25_000,
    });
    await page.waitForTimeout(2000);
    const overflow = await overflowReport(page);
    await page.screenshot({
      path: join(outDir, `${name}.png`),
      fullPage: false,
    });
    console.log("wrote", name, JSON.stringify(overflow));
    reports.push({ name, viewport, overflow });

    // Calendar-focused scroll
    const cal = page.getByRole("heading", {
      name: /Kalender latihan|Training calendar/,
    });
    if (await cal.count()) {
      await cal.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      const calName = name.replace("coach-", "calendar-");
      await page.screenshot({
        path: join(outDir, `${calName}.png`),
        fullPage: false,
      });
      console.log("wrote", calName);
      reports.push({
        name: calName,
        viewport,
        overflow: await overflowReport(page),
      });
    }

    // Workout detail open (desktop + mobile)
    if (name === "coach-desktop-1280" || name === "coach-mobile-390") {
      const detailBtn = page.getByRole("button", {
        name: /Lihat detail latihan|View workout detail/,
      });
      if (await detailBtn.count()) {
        await detailBtn.first().click();
        await page.waitForTimeout(2500);
        const detailName = name.replace("coach-", "workout-detail-");
        await page.screenshot({
          path: join(outDir, `${detailName}.png`),
          fullPage: false,
        });
        console.log("wrote", detailName);
        reports.push({
          name: detailName,
          viewport,
          overflow: await overflowReport(page),
        });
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
const failed = reports.filter((r) => r.overflow?.overflowX);
if (failed.length) {
  console.error("Horizontal overflow:", failed.map((f) => f.name));
  process.exitCode = 1;
} else {
  console.log("No horizontal overflow on Phase 5 captures.");
}
