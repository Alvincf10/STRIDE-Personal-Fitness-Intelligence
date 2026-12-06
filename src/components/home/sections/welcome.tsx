"use client";

import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { useLocale } from "@/lib/i18n";
import type { HomeDataQuality, HomeSyncStatus } from "@/components/home/types";

function greetingKey(now: Date) {
  const hour = now.getHours();
  if (hour < 11) return "greetingMorning" as const;
  if (hour < 15) return "greetingNoon" as const;
  if (hour < 18) return "greetingAfternoon" as const;
  return "greetingEvening" as const;
}

export function HomeWelcome({
  username,
  now,
  sync,
  dq,
}: {
  username: string;
  now: Date;
  sync: HomeSyncStatus | null;
  dq: HomeDataQuality | null;
}) {
  const { locale, home: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";
  const stamp =
    dq?.summary.lastActivitySyncAt ??
    dq?.summary.lastHealthSyncAt ??
    sync?.lastSuccessfulSyncAt ??
    null;
  const stampLabel = stamp
    ? new Date(stamp).toLocaleString(dateLocale, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : t.neverSynced;

  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="section-label">
          {now.toLocaleDateString(dateLocale, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </p>
        <h1 className="type-display mt-1 text-[var(--text)]">
          {t[greetingKey(now)]}, {username}
        </h1>
      </div>
      <Link
        href="/data-quality"
        className="pressable inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] sm:self-auto"
        aria-label={t.openDataQuality}
      >
        <RefreshCw className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden />
        <span>
          {t.latestSync} {stampLabel}
        </span>
      </Link>
    </header>
  );
}
