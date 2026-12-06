"use client";

import { useEffect, useMemo, useState } from "react";
import { HomeDashboard } from "@/components/home/home-dashboard";
import { recommendationToWorkoutType } from "@/components/home/decision-map";
import type {
  HomeDataQuality,
  HomeHrTrends,
  HomeOverview,
  HomePrescription,
  HomeRecovery,
  HomeSyncStatus,
  HomeTrainingDecision,
  HomeTrainingLoad,
  HomeVo2,
  HomeWorkoutPreview,
} from "@/components/home/types";
import { apiGet, peekApiCache } from "@/lib/client/api";
import { loadParallel } from "@/lib/client/load-parallel";

const HOME_OVERVIEW = "/api/v1/analytics/overview";
const HOME_WEEKLY = "/api/v1/analytics/weekly";
const HOME_SETTINGS = "/api/v1/settings";
const HOME_DECISION = "/api/v1/training-decision/today";
const HOME_PRESCRIPTION = "/api/v1/workouts/prescription?type=today";

export default function OverviewPage() {
  const [username, setUsername] = useState(
    () => peekApiCache<{ username: string }>("/api/auth/me")?.username ?? "pelari"
  );
  const [data, setData] = useState<HomeOverview | null>(
    () => peekApiCache<HomeOverview>(HOME_OVERVIEW) ?? null
  );
  const [sync, setSync] = useState<HomeSyncStatus | null>(
    () => peekApiCache<HomeSyncStatus>("/api/v1/sync/status") ?? null
  );
  const [dq, setDq] = useState<HomeDataQuality | null>(
    () => peekApiCache<HomeDataQuality>("/api/v1/data-quality/overview") ?? null
  );
  const [decision, setDecision] = useState<HomeTrainingDecision | null>(
    () => peekApiCache<HomeTrainingDecision>(HOME_DECISION) ?? null
  );
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [weeklyGoalKm, setWeeklyGoalKm] = useState<number | null>(() => {
    const settings = peekApiCache<{ weeklyDistanceGoalKm?: number }>(
      HOME_SETTINGS
    );
    const g = settings?.weeklyDistanceGoalKm;
    return typeof g === "number" && g > 0 ? g : null;
  });
  const [weekDistanceMeters, setWeekDistanceMeters] = useState<number | null>(
    () => {
      const weekly = peekApiCache<{ totalDistanceMeters?: number }>(HOME_WEEKLY);
      return weekly?.totalDistanceMeters != null
        ? weekly.totalDistanceMeters
        : null;
    }
  );
  const [weekSummaryAvailable, setWeekSummaryAvailable] = useState(
    () => peekApiCache(HOME_WEEKLY) !== undefined
  );
  const [load, setLoad] = useState<HomeTrainingLoad | null>(
    () =>
      peekApiCache<HomeTrainingLoad>(
        "/api/v1/performance/training-load?days=28"
      ) ?? null
  );
  const [recovery, setRecovery] = useState<HomeRecovery | null>(
    () => peekApiCache<HomeRecovery>("/api/v1/recovery/overview") ?? null
  );
  const [vo2, setVo2] = useState<HomeVo2 | null>(
    () => peekApiCache<HomeVo2>("/api/v1/analytics/vo2max") ?? null
  );
  const [hr, setHr] = useState<HomeHrTrends | null>(
    () => peekApiCache<HomeHrTrends>("/api/v1/analytics/heart-rate") ?? null
  );
  const [prescription, setPrescription] = useState<HomePrescription | null>(
    () => peekApiCache<HomePrescription>(HOME_PRESCRIPTION) ?? null
  );
  const [workoutPreview, setWorkoutPreview] =
    useState<HomeWorkoutPreview>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(
    () => peekApiCache<HomeOverview>(HOME_OVERVIEW) === undefined
  );
  const now = useMemo(() => new Date(), []);

  useEffect(() => {
    let cancelled = false;
    async function loadHome() {
      setError(null);
      await Promise.all([
        loadParallel(
          [
            {
              path: "/api/auth/me",
              apply: (me) =>
                setUsername((me as { username: string }).username),
            },
            {
              path: HOME_OVERVIEW,
              apply: (overview) => {
                setData(overview as HomeOverview);
                setLoading(false);
              },
            },
            {
              path: "/api/v1/sync/status",
              apply: (syncStatus) => setSync(syncStatus as HomeSyncStatus),
            },
            {
              path: "/api/v1/performance/training-load?days=28",
              apply: (trainingLoad) =>
                setLoad(trainingLoad as HomeTrainingLoad),
            },
            {
              path: "/api/v1/recovery/overview",
              apply: (recoveryOverview) =>
                setRecovery(recoveryOverview as HomeRecovery),
            },
            {
              path: "/api/v1/analytics/vo2max",
              apply: (vo2Trend) => setVo2(vo2Trend as HomeVo2),
            },
            {
              path: "/api/v1/analytics/heart-rate",
              apply: (hrTrends) => setHr(hrTrends as HomeHrTrends),
            },
            {
              path: "/api/v1/data-quality/overview",
              apply: (quality) => setDq(quality as HomeDataQuality),
            },
            {
              path: HOME_SETTINGS,
              apply: (settings) => {
                const g = (settings as { weeklyDistanceGoalKm?: number })
                  .weeklyDistanceGoalKm;
                setWeeklyGoalKm(
                  typeof g === "number" && Number.isFinite(g) && g > 0
                    ? g
                    : null
                );
              },
            },
            {
              path: HOME_WEEKLY,
              apply: (weekly) => {
                const meters = (weekly as { totalDistanceMeters?: number })
                  .totalDistanceMeters;
                setWeekDistanceMeters(
                  typeof meters === "number" && Number.isFinite(meters)
                    ? meters
                    : 0
                );
                setWeekSummaryAvailable(true);
              },
            },
            {
              path: HOME_PRESCRIPTION,
              apply: (rx) => setPrescription(rx as HomePrescription),
            },
          ],
          {
            isCancelled: () => cancelled,
            onError: (err) => {
              if (peekApiCache(HOME_OVERVIEW) === undefined) {
                setError(err.message);
              }
              if (peekApiCache(HOME_WEEKLY) === undefined) {
                setWeekSummaryAvailable(false);
                setWeekDistanceMeters(null);
              }
            },
          }
        ),
        (async () => {
          try {
            const trainingDecision = await apiGet<HomeTrainingDecision>(
              HOME_DECISION,
              peekApiCache(HOME_DECISION) !== undefined
                ? { cache: "reload" }
                : undefined
            );
            if (cancelled) return;
            setDecision(trainingDecision);
            setDecisionError(null);

            const workoutType = recommendationToWorkoutType(
              trainingDecision.recommendation
            );
            if (
              workoutType &&
              trainingDecision.status !== "INSUFFICIENT_DATA"
            ) {
              try {
                const preview = await apiGet<HomeWorkoutPreview>(
                  `/api/v1/workouts?preview=1&type=${encodeURIComponent(
                    workoutType
                  )}&gate=1`
                );
                if (!cancelled) setWorkoutPreview(preview);
              } catch {
                if (!cancelled) setWorkoutPreview(null);
              }
            } else if (!cancelled) {
              setWorkoutPreview(null);
            }
          } catch (err) {
            if (cancelled) return;
            if (peekApiCache(HOME_DECISION) !== undefined) return;
            setDecision(null);
            setDecisionError(
              err instanceof Error
                ? err.message
                : "Failed to load today's training decision."
            );
            setWorkoutPreview(null);
          }
        })(),
      ]);
      if (!cancelled) setLoading(false);
    }
    void loadHome();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <HomeDashboard
      username={username}
      now={now}
      loading={loading}
      error={error}
      data={data}
      sync={sync}
      dq={dq}
      decision={decision}
      decisionError={decisionError}
      weeklyGoalKm={weeklyGoalKm}
      weekDistanceMeters={weekDistanceMeters}
      weekSummaryAvailable={weekSummaryAvailable}
      load={load}
      recovery={recovery}
      vo2={vo2}
      hr={hr}
      prescription={prescription}
      workoutPreview={workoutPreview}
    />
  );
}
