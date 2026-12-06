import type { Locale } from "./types";

/** Chrome + shared UI strings only (Phase 1 language foundation). */
export const chromeMessages = {
  id: {
    brandTagline: "Inteligensi kebugaran",
    navAria: "Utama",
    moreAria: "Lainnya",
    moreTitle: "Lainnya",
    moreDescription:
      "Pemulihan, AI Coach, target, perjalanan, dan pengaturan Garmin.",
    closeMenu: "Tutup menu",
    settingsShort: "Atur",
    settingsAria: "Pengaturan dan Garmin",
    homeAria: "Beranda STRIDE",
    logout: "Keluar",
    language: "Bahasa",
    languageId: "Indonesia",
    languageEn: "English",
    loading: "Memuat…",
    loadFailed: "Gagal memuat",
    nav: {
      home: "Beranda",
      activities: "Aktivitas Saya",
      performance: "Performa",
      recovery: "Pemulihan",
      coach: "Coach",
      aiCoach: "AI Coach",
      weeklyReview: "Ulasan Mingguan",
      goals: "Target & Race",
      journey: "Perjalanan Saya",
      dataQuality: "Kualitas Data",
      settings: "Pengaturan & Garmin",
    },
    navShort: {
      home: "Home",
      activities: "Lari",
      performance: "Perf",
      coach: "Coach",
      more: "Lainnya",
    },
  },
  en: {
    brandTagline: "Fitness intelligence",
    navAria: "Primary",
    moreAria: "More",
    moreTitle: "More",
    moreDescription:
      "Recovery, AI Coach, goals, journey, and Garmin settings.",
    closeMenu: "Close menu",
    settingsShort: "Settings",
    settingsAria: "Settings and Garmin",
    homeAria: "STRIDE home",
    logout: "Log out",
    language: "Language",
    languageId: "Indonesia",
    languageEn: "English",
    loading: "Loading…",
    loadFailed: "Failed to load",
    nav: {
      home: "Home",
      activities: "My Activities",
      performance: "Performance",
      recovery: "Recovery",
      coach: "Coach",
      aiCoach: "AI Coach",
      weeklyReview: "Weekly Review",
      goals: "Goals & Races",
      journey: "My Journey",
      dataQuality: "Data Quality",
      settings: "Settings & Garmin",
    },
    navShort: {
      home: "Home",
      activities: "Runs",
      performance: "Perf",
      coach: "Coach",
      more: "More",
    },
  },
} as const satisfies Record<Locale, Record<string, unknown>>;

export type ChromeMessages = (typeof chromeMessages)[Locale];

export function getChromeMessages(locale: Locale): ChromeMessages {
  return chromeMessages[locale] ?? chromeMessages.id;
}
