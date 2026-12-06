import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = join(__dirname, "..", "docs", "prototypes", "phase6-ai-coach", "evidence-desk.html");
const outDir = join(__dirname, "..", "docs", "images", "phase6-ai-coach", "prototype");
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(html).href;

const shots = [
  ["desktop-1280", { width: 1280, height: 800 }],
  ["tablet-768", { width: 768, height: 1024 }],
  ["mobile-390", { width: 390, height: 844 }],
];

const browser = await chromium.launch({ headless: true });
try {
  for (const [name, viewport] of shots) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: false });
    console.log("wrote", name);

    await page.goto(url + "?empty=1", { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(outDir, `${name}-empty.png`), fullPage: false });
    console.log("wrote", name + "-empty");
    await context.close();
  }
} finally {
  await browser.close();
}
