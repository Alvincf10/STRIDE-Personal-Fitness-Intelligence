import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  LOCALES,
  getChromeMessages,
} from "@/lib/i18n";
import {
  DESKTOP_NAV,
  MOBILE_MORE,
  MOBILE_PRIMARY,
  isNavActive,
  navLabel,
  navShortLabel,
} from "@/components/dashboard/nav-config";

describe("i18n chrome foundation", () => {
  it("defaults to Indonesian", () => {
    expect(DEFAULT_LOCALE).toBe("id");
    expect(LOCALES).toEqual(["id", "en"]);
  });

  it("exposes matching nav keys in both locales", () => {
    const id = getChromeMessages("id");
    const en = getChromeMessages("en");
    expect(Object.keys(id.nav).sort()).toEqual(Object.keys(en.nav).sort());
    expect(Object.keys(id.navShort).sort()).toEqual(
      Object.keys(en.navShort).sort()
    );
  });

  it("keeps Indonesian chrome labels stable for regression", () => {
    const t = getChromeMessages("id");
    expect(navLabel(t, "activities")).toBe("Aktivitas Saya");
    expect(navShortLabel(t, "activities")).toBe("Lari");
    expect(navLabel(t, "settings")).toBe("Pengaturan & Garmin");
    expect(t.logout).toBe("Keluar");
  });

  it("exposes English navigation voice from DESIGN.md", () => {
    const t = getChromeMessages("en");
    expect(navLabel(t, "home")).toBe("Home");
    expect(navLabel(t, "activities")).toBe("My Activities");
    expect(navLabel(t, "goals")).toBe("Goals & Races");
    expect(navLabel(t, "journey")).toBe("My Journey");
    expect(navShortLabel(t, "more")).toBe("More");
  });
});

describe("nav config", () => {
  it("preserves route inventory without duplicates", () => {
    const hrefs = DESKTOP_NAV.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toEqual([
      "/home",
      "/activities",
      "/performance",
      "/recovery",
      "/coach",
      "/ai-coach",
      "/weekly-review",
      "/goals-races",
      "/journey",
      "/data-quality",
      "/settings",
    ]);
  });

  it("keeps mobile primary + more covering desktop destinations", () => {
    const covered = new Set([
      ...MOBILE_PRIMARY.map((i) => i.href),
      ...MOBILE_MORE.map((i) => i.href),
    ]);
    for (const item of DESKTOP_NAV) {
      expect(covered.has(item.href)).toBe(true);
    }
    expect(MOBILE_PRIMARY).toHaveLength(4);
  });

  it("detects nested active routes", () => {
    expect(isNavActive("/activities/abc", "/activities")).toBe(true);
    expect(isNavActive("/home", "/activities")).toBe(false);
  });
});
