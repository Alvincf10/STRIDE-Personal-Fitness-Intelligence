"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { DistanceTrendChart } from "@/components/charts/distance-trend";
import { Sparkline } from "@/components/home/sections/sparkline";
import { fillTemplate, useLocale } from "@/lib/i18n";
import { formatDistance, formatPace } from "@/lib/utils/units";
import { Panel } from "@/components/shared/ui";
import type {
  HomeHrTrends,
  HomeOverview,
  HomeRecovery,
  HomeTrainingLoad,
} from "@/components/home/types";

function CompactCard({
  label,
  children,
  href,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  href?: string;
  className?: string;
}) {
  const inner = (
    <Panel className={`h-full min-w-0 p-3 sm:p-4 ${className}`}>
      <p className="section-label">{label}</p>
      {children}
    </Panel>
  );
  if (!href) return inner;
  return (
    <Link href={href} className="pressable block h-full min-w-0">
      {inner}
    </Link>
  );
}

export function HomeMetricGrid({
  recovery,
  load,
  hr,
  weekDistanceMeters,
  weekSummaryAvailable,
  trend,
  latestActivity,
}: {
  recovery: HomeRecovery | null;
  load: HomeTrainingLoad | null;
  hr: HomeHrTrends | null;
  weekDistanceMeters: number | null;
  weekSummaryAvailable: boolean;
  trend: HomeOverview["weeklyDistanceTrend"];
  latestActivity: HomeOverview["recentActivities"][number] | undefined;
}) {
  const { locale, home: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";

  const bodyBatterySeries =
    recovery?.recent
      ?.map((d) => d.bodyBattery)
      .filter((v): v is number => typeof v === "number") ?? [];
  const latestBattery = [...(recovery?.recent ?? [])]
    .reverse()
    .find((d) => typeof d.bodyBattery === "number");

  const rhrSeries =
    hr?.restingHeartRate
      ?.map((d) => d.restingHeartRateBpm)
      .filter((v): v is number => typeof v === "number") ?? [];
  const latestRhr = hr?.restingHeartRate.length
    ? [...hr.restingHeartRate]
        .reverse()
        .find((d) => d.restingHeartRateBpm != null)
    : null;

  const recoveryTone =
    recovery?.status === "ok"
      ? "ok"
      : recovery?.status === "insufficient_data"
        ? "insufficient"
        : "attention";

  return (
    <section className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-4">
      <CompactCard label={t.bodyBattery}>
        <p className="metric-figure mt-2 text-2xl font-extrabold text-[var(--accent)] sm:text-3xl">
          {latestBattery?.bodyBattery != null
            ? latestBattery.bodyBattery
            : t.unavailable}
        </p>
        <Sparkline values={bodyBatterySeries} className="mt-2 h-7 w-full" />
        {latestBattery?.date ? (
          <p className="mt-1 truncate text-[10px] text-[var(--muted)]">
            {latestBattery.date}
          </p>
        ) : null}
      </CompactCard>

      <CompactCard label={t.formScore} href="/performance">
        <p className="metric-figure mt-2 text-2xl font-extrabold sm:text-3xl">
          {load?.available
            ? load.impulseResponse.formScore.toFixed(1)
            : t.unavailable}
        </p>
        <p className="mt-2 text-[10px] leading-snug text-[var(--muted)] sm:text-xs">
          {load?.available
            ? fillTemplate(t.ctlAtl, {
                ctl: load.impulseResponse.chronicLoad.toFixed(0),
                atl: load.impulseResponse.acuteLoad.toFixed(0),
              })
            : t.unavailable}
        </p>
      </CompactCard>

      <CompactCard label={t.restingHr}>
        <p className="metric-figure mt-2 text-2xl font-extrabold sm:text-3xl">
          {latestRhr?.restingHeartRateBpm != null
            ? `${Math.round(latestRhr.restingHeartRateBpm)}`
            : t.unavailable}
        </p>
        {latestRhr?.restingHeartRateBpm != null ? (
          <p className="text-xs text-[var(--muted)]">{t.bpm}</p>
        ) : null}
        <Sparkline values={rhrSeries} className="mt-2 h-7 w-full" />
      </CompactCard>

      <CompactCard
        label={t.weeklyProgress}
        href="/performance"
        className="col-span-3 lg:col-span-1"
      >
        <p className="metric-figure mt-2 text-2xl font-extrabold sm:text-3xl">
          {weekSummaryAvailable
            ? formatDistance(weekDistanceMeters ?? 0, "km")
            : t.unavailable}
        </p>
        <div className="mt-2 h-16 w-full sm:h-20">
          {trend.length ? (
            <DistanceTrendChart data={trend} heightClass="h-16 sm:h-20" />
          ) : (
            <p className="text-xs text-[var(--muted)]">{t.unavailable}</p>
          )}
        </div>
      </CompactCard>

      <CompactCard
        label={t.recovery}
        href="/recovery"
        className="col-span-3 sm:col-span-1"
      >
        <div className="mt-2 flex items-start gap-2">
          {recoveryTone === "ok" ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
              aria-hidden
            />
          ) : (
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]"
              aria-hidden
            />
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold leading-snug">
              {recoveryTone === "ok"
                ? t.recoveryOk
                : recoveryTone === "insufficient"
                  ? t.recoveryInsufficient
                  : t.needsAttention}
            </p>
            <p className="mt-1 line-clamp-3 text-xs text-[var(--muted)]">
              {recovery?.label ?? t.unavailable}
            </p>
          </div>
        </div>
      </CompactCard>

      <CompactCard
        label={t.recentActivity}
        href={
          latestActivity ? `/activities/${latestActivity._id}` : "/activities"
        }
        className="col-span-3 sm:col-span-2 lg:col-span-1"
      >
        {latestActivity ? (
          <>
            <p className="mt-2 truncate text-sm font-bold">
              {latestActivity.activityName || t.recentActivity}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {new Date(latestActivity.startedAt).toLocaleDateString(dateLocale)}
            </p>
            <p className="metric-figure mt-2 text-base font-bold">
              {formatDistance(latestActivity.distanceMeters, "km") ===
              "Unavailable"
                ? t.unavailable
                : formatDistance(latestActivity.distanceMeters, "km")}
              {" · "}
              {formatPace(latestActivity.averagePaceSecPerKm, "min/km") ===
              "Unavailable"
                ? t.unavailable
                : formatPace(latestActivity.averagePaceSecPerKm, "min/km")}
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm font-bold">{t.noRunsTitle}</p>
            <p className="mt-1 text-xs text-[var(--muted)]">{t.noRunsBody}</p>
          </>
        )}
      </CompactCard>
    </section>
  );
}
