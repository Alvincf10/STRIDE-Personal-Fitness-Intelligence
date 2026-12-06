/**
 * Phase 6 before-state audit screenshots.
 * APP_URL=http://127.0.0.1:3000 node scripts/capture-phase6-audit.mjs
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..", "docs", "images");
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
      bodyScrollWidth: body.scrollWidth,
      scrollHeight,
      viewportHeight: window.innerHeight,
      screens: scrollHeight / window.innerHeight,
      overflowX:
        doc.scrollWidth > doc.clientWidth + 1 ||
        body.scrollWidth > body.clientWidth + 1,
    };
  });
}

const pages = [
  { path: "/goals-races", key: "goals", out: join(root, "phase6-goals", "before") },
  { path: "/ai-coach", key: "ai-coach", out: join(root, "phase6-audit", "before") },
  { path: "/weekly-review", key: "weekly", out: join(root, "phase6-audit", "before") },
  { path: "/settings", key: "settings", out: join(root, "phase6-audit", "before") },
];

const viewports = [
  ["desktop-1280", { width: 1280, height: 800 }],
  ["tablet-768", { width: 768, height: 1024 }],
  ["mobile-390", { width: 390, height: 844 }],
];

const browser = await chromium.launch({ headless: true });
const reports = [];

try {
  for (const p of pages) {
    mkdirSync(p.out, { recursive: true });
    for (const [name, viewport] of viewports) {
      const context = await browser.newContext({
        viewport,
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      await signIn(page);
      await page.goto(`${baseURL}${p.path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1800);
      const overflow = await overflowReport(page);
      const file = `${p.key}-${name}.png`;
      await page.screenshot({
        path: join(p.out, file),
        fullPage: false,
      });
      console.log("wrote", file, JSON.stringify(overflow));
      reports.push({ page: p.path, name: file, viewport, overflow });
      await context.close();
    }
  }

  mkdirSync(join(root, "phase6-audit", "before"), { recursive: true });
  writeFileSync(
    join(root, "phase6-audit", "before", "overflow-report.json"),
    JSON.stringify(reports, null, 2)
  );
  writeFileSync(
    join(root, "phase6-goals", "before", "overflow-report.json"),
    JSON.stringify(
      reports.filter((r) => r.page === "/goals-races"),
      null,
      2
    )
  );
} finally {
  await browser.close();
}
