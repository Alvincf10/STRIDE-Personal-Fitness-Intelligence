"use client";

import { ErrorState, LoadingState } from "@/components/shared/ui";
import { useLocale } from "@/lib/i18n";
import { HomeWelcome } from "@/components/home/sections/welcome";
import { HomeTodayTraining } from "@/components/home/sections/today-training";
import { HomeMetricGrid } from "@/components/home/sections/metric-grid";
import type { HomeDashboardData } from "@/components/home/types";

/**
 * Mockup-aligned Home IA:
 * 1) Greeting + sync pill
 * 2) Dominant Today's Training (recommendation ≠ evidence)
 * 3) Compact metric grid (body battery, form, RHR, week, recovery, latest run)
 */
export function HomeDashboard(props: HomeDashboardData) {
  const { home: t } = useLocale();
  const {
    username,
    now,
    loading,
    error,
    data,
    sync,
    dq,
    decision,
    decisionError,
    weekDistanceMeters,
    weekSummaryAvailable,
    load,
    recovery,
    hr,
    prescription,
  } = props;

  return (
    <div className="space-y-4 md:space-y-5">
      <HomeWelcome username={username} now={now} sync={sync} dq={dq} />

      {loading && !data ? <LoadingState label={t.loading} /> : null}
      {error && !data ? <ErrorState message={error} /> : null}

      {data ? (
        <>
          <HomeTodayTraining
            decision={decision}
            decisionError={decisionError}
            prescription={prescription}
          />

          <HomeMetricGrid
            recovery={recovery}
            load={load}
            hr={hr}
            weekDistanceMeters={weekDistanceMeters}
            weekSummaryAvailable={weekSummaryAvailable}
            trend={data.weeklyDistanceTrend}
            latestActivity={data.recentActivities[0]}
          />
        </>
      ) : null}
    </div>
  );
}
