import { expect, test } from "@playwright/test";

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Nama pengguna").fill("owner");
  await page.getByLabel("Kata sandi").fill("change-me");
  await page.getByRole("button", { name: "Masuk ke dasbor" }).click();
  await expect(page).toHaveURL(/\/home/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Selamat/, {
    timeout: 20_000,
  });
}

async function primaryNav(page: import("@playwright/test").Page) {
  return page.getByRole("navigation", { name: "Utama" }).locator("visible=true");
}

async function openNavLink(
  page: import("@playwright/test").Page,
  names: RegExp | string
) {
  const nav = await primaryNav(page);
  await nav.getByRole("link", { name: names }).click();
}

async function openSecondary(
  page: import("@playwright/test").Page,
  label: string
) {
  const desktop = page
    .locator("aside")
    .getByRole("link", { name: label });
  if (await desktop.isVisible().catch(() => false)) {
    await desktop.click();
    return;
  }
  await page.getByRole("button", { name: "Lainnya" }).locator("visible=true").first().click();
  await page.getByRole("dialog").getByRole("link", { name: label }).click();
}

test.describe("STRIDE dashboard", () => {
  test("login and land on Home", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Selamat/);
    await expect(page.getByText("VO2 Max", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lari terbaru" })).toBeVisible();
  });

  test("friendly navigation reaches core pages", async ({ page }) => {
    await signIn(page);

    await openNavLink(page, /^(Aktivitas Saya|Lari)$/);
    await expect(page).toHaveURL(/\/activities/);
    await expect(page.getByRole("heading", { name: "Setiap langkah, tersimpan" })).toBeVisible();

    await openNavLink(page, /^Coach$/);
    await expect(page).toHaveURL(/\/coach/);
    await expect(
      page.getByRole("heading", { name: "Keputusan latihan hari ini" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Riwayat keputusan" })
    ).toBeVisible({ timeout: 20_000 });

    await openSecondary(page, "AI Coach");
    await expect(page).toHaveURL(/\/ai-coach/);
    await expect(
      page.getByRole("heading", { name: "Tanyakan data lari Anda" })
    ).toBeVisible();

    await openSecondary(page, "Ulasan Mingguan");
    await expect(page).toHaveURL(/\/weekly-review/);
    await expect(
      page.getByRole("heading", { name: "Minggu Anda, dijelaskan" })
    ).toBeVisible();

    // Performance is a primary tab on mobile; still in the desktop aside.
    await openNavLink(page, /^(Performa|Perf)$/);
    await expect(page).toHaveURL(/\/performance/);
    await expect(
      page.getByRole("heading", { name: "Running DNA & progres" })
    ).toBeVisible();

    // Journey lives under More on mobile; desktop aside still lists it.
    await openSecondary(page, "Perjalanan Saya");
    await expect(page).toHaveURL(/\/journey/);
    await expect(
      page.getByRole("heading", { name: "Progres yang terasa" })
    ).toBeVisible();

    await openSecondary(page, "Pemulihan");
    await expect(page).toHaveURL(/\/recovery/);
    await expect(
      page.getByRole("heading", { name: "Perhatikan sinyal-sinyal kecil" })
    ).toBeVisible();

    await openSecondary(page, "Target & Race");
    await expect(page).toHaveURL(/\/goals-races/);
    await expect(
      page.getByRole("heading", { name: "Tetapkan target berdasarkan data" })
    ).toBeVisible();

    await openSecondary(page, "Kualitas Data");
    await expect(page).toHaveURL(/\/data-quality/);
    await expect(
      page.getByRole("heading", { name: "Isi gudang data Garmin" })
    ).toBeVisible();

    await openSecondary(page, "Pengaturan & Garmin");
    await expect(page).toHaveURL(/\/settings/);
    await expect(
      page.getByRole("heading", { name: "Sesuaikan dengan kebutuhan Anda" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /AI \(DeepSeek\)/ })
    ).toBeVisible({ timeout: 20_000 });
  });

  test("unauthorized home redirects to login", async ({ page }) => {
    await page.goto("/home");
    await expect(page).toHaveURL(/\/login/);
  });
});
