"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DistanceTrendChart } from "@/components/charts/distance-trend";
import { MobileHome } from "@/components/home/mobile-home";
import { WeeklyGoalPanel } from "@/components/home/weekly-goal-panel";
import { RunCard } from "@/components/running/run-card";
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
} from "@/components/shared/ui";
import { apiGet, peekApiCache } from "@/lib/client/api";
import { loadParallel } from "@/lib/client/load-parallel";
import {
  formatDistance,
  formatDuration,
  formatPace,
} from "@/lib/utils/units";

type Overview = {
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  activityCount: number;
  averagePaceSecPerKm?: number;
  averageHeartRateBpm?: number;
  weeklyDistanceTrend: Array<{ weekStart: string; distanceMeters: number }>;
  recentActivities: Array<{
    _id: string;
    activityName?: string;
    startedAt: string;
    distanceMeters?: number;
    durationSeconds?: number;
    averagePaceSecPerKm?: number;
    averageHeartRateBpm?: number;
  }>;
};

type SyncStatus = {
  lastSuccessfulSyncAt: string | null;
};

type DataQualitySummary = {
  summary: {
    activitySyncStatus: string;
    healthSyncStatus: string;
    lastActivitySyncAt: string | null;
    lastHealthSyncAt: string | null;
    featuresBlocked: number;
    hrSampleActivities: number;
    dailyMetricDays: number;
  };
  readiness?: Array<{
    featureId: string;
    label: string;
    status: string;
    nextAction?: string | null;
  }>;
};

type TrainingDecisionHome = {
  recommendation: string;
  status: string;
  summary: string;
  title?: string;
  description?: string;
  ruleVersion: string;
  reasons: Array<{ code: string; message: string; severity: string }>;
  dataSufficiency: { status: string };
};

type TrainingLoadSummary = {
  available: boolean;
  impulseResponse: {
    formScore: number;
    acuteLoad: number;
    chronicLoad: number;
  };
  volume: { last7Days: { strideEstimatedLoad: number } };
};

type RecoveryOverview = {
  status: string;
  label: string;
  latestDate?: string;
  recent: Array<{ date: string; bodyBattery?: number }>;
};

type Vo2 = { available: boolean; points: Array<{ date: string; vo2Max?: number }> };
type HrTrends = {
  restingHeartRate: Array<{ date: string; restingHeartRateBpm?: number }>;
};

function greetingFor(now: Date) {
  const hour = now.getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

const HOME_OVERVIEW = "/api/v1/analytics/overview";
const HOME_WEEKLY = "/api/v1/analytics/weekly";
const HOME_SETTINGS = "/api/v1/settings";
const HOME_DECISION = "/api/v1/training-decision/today";

export default function OverviewPage() {
  const [username, setUsername] = useState(
    () => peekApiCache<{ username: string }>("/api/auth/me")?.username ?? "pelari"
  );
  const [data, setData] = useState<Overview | null>(
    () => peekApiCache<Overview>(HOME_OVERVIEW) ?? null
  );
  const [sync, setSync] = useState<SyncStatus | null>(
    () => peekApiCache<SyncStatus>("/api/v1/sync/status") ?? null
  );
  const [dq, setDq] = useState<DataQualitySummary | null>(
    () =>
      peekApiCache<DataQualitySummary>("/api/v1/data-quality/overview") ?? null
  );
  const [decision, setDecision] = useState<TrainingDecisionHome | null>(
    () => peekApiCache<TrainingDecisionHome>(HOME_DECISION) ?? null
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
  const [load, setLoad] = useState<TrainingLoadSummary | null>(
    () =>
      peekApiCache<TrainingLoadSummary>(
        "/api/v1/performance/training-load?days=28"
      ) ?? null
  );
  const [recovery, setRecovery] = useState<RecoveryOverview | null>(
    () => peekApiCache<RecoveryOverview>("/api/v1/recovery/overview") ?? null
  );
  const [vo2, setVo2] = useState<Vo2 | null>(
    () => peekApiCache<Vo2>("/api/v1/analytics/vo2max") ?? null
  );
  const [hr, setHr] = useState<HrTrends | null>(
    () => peekApiCache<HrTrends>("/api/v1/analytics/heart-rate") ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(
    () => peekApiCache<Overview>(HOME_OVERVIEW) === undefined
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
                setData(overview as Overview);
                setLoading(false);
              },
            },
            {
              path: "/api/v1/sync/status",
              apply: (syncStatus) => setSync(syncStatus as SyncStatus),
            },
            {
              path: "/api/v1/performance/training-load?days=28",
              apply: (trainingLoad) =>
                setLoad(trainingLoad as TrainingLoadSummary),
            },
            {
              path: "/api/v1/recovery/overview",
              apply: (recoveryOverview) =>
                setRecovery(recoveryOverview as RecoveryOverview),
            },
            {
              path: "/api/v1/analytics/vo2max",
              apply: (vo2Trend) => setVo2(vo2Trend as Vo2),
            },
            {
              path: "/api/v1/analytics/heart-rate",
              apply: (hrTrends) => setHr(hrTrends as HrTrends),
            },
            {
              path: "/api/v1/data-quality/overview",
              apply: (quality) => setDq(quality as DataQualitySummary),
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
            const trainingDecision = await apiGet<TrainingDecisionHome>(
              HOME_DECISION,
              peekApiCache(HOME_DECISION) !== undefined
                ? { cache: "reload" }
                : undefined
            );
            if (cancelled) return;
            setDecision(trainingDecision);
            setDecisionError(null);
          } catch (err) {
            if (cancelled) return;
            if (peekApiCache(HOME_DECISION) !== undefined) return;
            setDecision(null);
            setDecisionError(
              err instanceof Error
                ? err.message
                : "Gagal memuat keputusan latihan hari ini."
            );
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

  const latestVo2 =
    vo2?.available && vo2.points.length
      ? vo2.points[vo2.points.length - 1]
      : null;

  const latestRhr = hr?.restingHeartRate.length
    ? [...hr.restingHeartRate].reverse().find((d) => d.restingHeartRateBpm != null)
    : null;

  const latestBodyBattery =
    recovery?.recent?.find((d) => typeof d.bodyBattery === "number") ?? null;

  const decisionMissing = !decision && Boolean(decisionError);
  const weeklyGoalInput = {
    weeklyDistanceGoalKm: weeklyGoalKm,
    weekDistanceMeters,
    weekSummaryAvailable,
  };

  const milestones = useMemo(() => {
    if (!data?.recentActivities.length) return [];
    const withDistance = data.recentActivities.filter(
      (a) => typeof a.distanceMeters === "number"
    );
    const longest = [...withDistance].sort(
      (a, b) => (b.distanceMeters ?? 0) - (a.distanceMeters ?? 0)
    )[0];
    const withPace = data.recentActivities.filter(
      (a) => typeof a.averagePaceSecPerKm === "number"
    );
    const fastest = [...withPace].sort(
      (a, b) => (a.averagePaceSecPerKm ?? 0) - (b.averagePaceSecPerKm ?? 0)
    )[0];
    const items = [];
    if (longest) {
      items.push({
        label: "Lari terjauh terbaru",
        value: formatDistance(longest.distanceMeters, "km"),
      });
    }
    if (fastest) {
      items.push({
        label: "Pace tercepat terbaru",
        value: formatPace(fastest.averagePaceSecPerKm, "min/km"),
      });
    }
    items.push({
      label: "Lari yang ditampilkan",
      value: String(data.activityCount),
    });
    return items;
  }, [data]);

  return (
    <div>
      <div className="md:hidden">
        <MobileHome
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
        />
      </div>

      <div className="hidden md:block">
      <div className="mb-6">
        <p className="section-label">
          {now.toLocaleDateString("id-ID", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </p>
        <h1 className="mt-2 text-[clamp(1.9rem,5vw,2.75rem)] font-extrabold tracking-tight">
          {greetingFor(now)}, {username}
        </h1>
        <p className="mt-2 max-w-xl text-sm text-[var(--muted)] sm:text-base">
          Ringkasan lari Anda dari Garmin. Data yang belum tersedia tidak akan
          ditampilkan.
        </p>
        {dq ? (
          <Link
            href="/data-quality"
            className="mt-4 block rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/70 px-3 py-3 text-xs sm:text-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  dq.summary.featuresBlocked > 0 ||
                  dq.summary.dailyMetricDays === 0
                    ? "warning"
                    : "accent"
                }
              >
                Kualitas data
              </Badge>
              <span className="text-[var(--muted)]">
                Aktivitas {dq.summary.activitySyncStatus} · Kesehatan{" "}
                {dq.summary.healthSyncStatus} · hari dengan data harian{" "}
                {dq.summary.dailyMetricDays} · sampel HR{" "}
                {dq.summary.hrSampleActivities}
              </span>
            </div>
            {dq.summary.featuresBlocked > 0
              ? (() => {
                  const blocked = (dq.readiness ?? []).find(
                    (f) =>
                      f.nextAction &&
                      ["insufficient", "insufficient_data", "unavailable", "stale", "invalid", "not_synced", "empty"].includes(
                        f.status
                      )
                  );
                  return blocked?.nextAction ? (
                    <p className="mt-2 text-[var(--text)]">
                      Berikutnya: {blocked.nextAction}
                    </p>
                  ) : (
                    <p className="mt-2 text-[var(--muted)]">
                      {dq.summary.featuresBlocked} fitur terblokir — buka
                      Kualitas Data.
                    </p>
                  );
                })()
              : null}
          </Link>
        ) : sync?.lastSuccessfulSyncAt ? (
          <p className="mt-3 text-xs text-[var(--muted)]">
            Sinkronisasi terakhir{" "}
            {new Date(sync.lastSuccessfulSyncAt).toLocaleString("id-ID")}
          </p>
        ) : null}
      </div>

      {loading && !data ? (
        <LoadingState label="Memuat beranda Anda…" />
      ) : null}
      {error && !data ? <ErrorState message={error} /> : null}

      {data ? (
        <div className="space-y-5">
          <Panel hero>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="section-label">Hari ini</p>
                {decisionMissing ? (
                  <>
                    <p className="mt-2 text-2xl font-extrabold sm:text-3xl">
                      Keputusan hari ini tidak tersedia
                    </p>
                    <p className="mt-2 text-sm text-[var(--muted)]">
                      {decisionError}
                    </p>
                    <p className="mt-2 text-sm text-[var(--muted)]">
                      Beranda tidak akan menampilkan rekomendasi pengganti. Buka
                      Coach atau Kualitas Data untuk memperbaikinya.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-2xl font-extrabold sm:text-3xl">
                      {decision?.status === "INSUFFICIENT_DATA"
                        ? "Belum ada rekomendasi"
                        : decision?.title ??
                          decision?.summary ??
                          "Memuat keputusan hari ini…"}
                    </p>
                    <p className="mt-2 text-sm text-[var(--muted)]">
                      {decision?.status === "INSUFFICIENT_DATA"
                        ? decision.description ??
                          "Kualitas data belum cukup untuk menentukan sesi secara bertanggung jawab. Buka Kualitas Data untuk mengatasi kendala."
                        : decision?.description ??
                          decision?.summary ??
                          "Menunggu Keputusan Latihan."}
                    </p>
                    {decision ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            decision.status === "READY"
                              ? "accent"
                              : decision.status === "INSUFFICIENT_DATA"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {decision.recommendation} · {decision.status}
                        </Badge>
                        <Badge>keputusan v{decision.ruleVersion}</Badge>
                        {decision.status === "INSUFFICIENT_DATA" ? (
                          <Link
                            href="/data-quality"
                            className="text-xs text-[var(--accent)] underline-offset-2 hover:underline"
                          >
                            Perbaiki kualitas data
                          </Link>
                        ) : decision.reasons[0] ? (
                          <span className="text-xs text-[var(--muted)]">
                            {decision.reasons[0].message}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    {decision?.reasons && decision.reasons.length > 1 ? (
                      <ul className="mt-3 space-y-1 text-xs text-[var(--muted)]">
                        {decision.reasons.slice(1, 4).map((r) => (
                          <li key={r.code}>
                            {r.severity !== "INFO" ? `${r.severity}: ` : null}
                            {r.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge tone="accent">
                  Tersinkron{" "}
                  {sync?.lastSuccessfulSyncAt
                    ? new Date(sync.lastSuccessfulSyncAt).toLocaleString("id-ID")
                    : "belum pernah"}
                </Badge>
                <Link
                  href="/coach"
                  className="text-sm font-semibold text-[var(--accent)]"
                >
                  Buka Coach
                </Link>
              </div>
            </div>
          </Panel>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Panel hero>
              <p className="section-label">Body Battery</p>
              <p className="metric-figure mt-3 text-4xl font-extrabold text-[var(--accent)]">
                {latestBodyBattery?.bodyBattery != null
                  ? latestBodyBattery.bodyBattery
                  : "tidak tersedia"}
              </p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {latestBodyBattery?.bodyBattery != null
                  ? `Garmin · ${latestBodyBattery.date}`
                  : "Belum tersedia hingga sinkronisasi kesehatan memuat Body Battery."}
              </p>
            </Panel>

            <Panel>
              <p className="section-label">Form STRIDE</p>
              <p className="metric-figure mt-3 text-4xl font-extrabold">
                {load?.available
                  ? load.impulseResponse.formScore.toFixed(1)
                  : "tidak tersedia"}
              </p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {load?.available
                  ? `CTL ${load.impulseResponse.chronicLoad.toFixed(0)} · ATL ${load.impulseResponse.acuteLoad.toFixed(0)} · beban 7 hari ${load.volume.last7Days.strideEstimatedLoad}`
                  : "Memerlukan data lari dengan zona untuk menghitung beban Edwards."}
              </p>
            </Panel>

            <Panel>
              <p className="section-label">Detak jantung istirahat</p>
              <p className="metric-figure mt-3 text-4xl font-extrabold">
                {latestRhr?.restingHeartRateBpm != null
                  ? `${Math.round(latestRhr.restingHeartRateBpm)}`
                  : "tidak tersedia"}
              </p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {latestRhr?.restingHeartRateBpm != null
                  ? `bpm · ${latestRhr.date}`
                  : recovery?.label ??
                    "Belum tersedia hingga sinkronisasi kesehatan menyediakan HR istirahat."}
              </p>
            </Panel>
          </div>

          <WeeklyGoalPanel input={weeklyGoalInput} />

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel hero className="lg:col-span-1">
              <p className="section-label">VO2 Max</p>
              <p className="metric-figure mt-3 text-5xl font-extrabold text-[var(--accent)]">
                {latestVo2?.vo2Max != null
                  ? latestVo2.vo2Max
                  : "tidak tersedia"}
              </p>
              <p className="mt-3 text-sm text-[var(--muted)]">
                {latestVo2
                  ? `Nilai Garmin terbaru · ${latestVo2.date}`
                  : "Belum tersedia hingga Garmin menyediakan VO2 Max untuk akun Anda."}
              </p>
            </Panel>
            <Panel className="lg:col-span-2">
              <p className="section-label">Pintasan</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/activities/compare"
                  className="pressable inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-[var(--border)] px-4 text-sm font-semibold"
                >
                  Bandingkan lari
                </Link>
                <Link
                  href="/journey/report"
                  className="pressable inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-[var(--border)] px-4 text-sm font-semibold"
                >
                  Laporan mingguan
                </Link>
                <Link
                  href="/goals-races"
                  className="pressable inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-[var(--border)] px-4 text-sm font-semibold"
                >
                  Prediksi lomba
                </Link>
              </div>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Panel className="lg:col-span-3">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold">Lari mingguan</h2>
                <Badge tone="accent">28 hari</Badge>
              </div>
              <DistanceTrendChart data={data.weeklyDistanceTrend} />
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <p className="section-label">Jarak</p>
                  <p className="metric-figure mt-1 font-bold">
                    {formatDistance(data.totalDistanceMeters, "km")}
                  </p>
                </div>
                <div>
                  <p className="section-label">Waktu</p>
                  <p className="metric-figure mt-1 font-bold">
                    {formatDuration(data.totalDurationSeconds)}
                  </p>
                </div>
                <div>
                  <p className="section-label">Lari</p>
                  <p className="metric-figure mt-1 font-bold">
                    {data.activityCount}
                  </p>
                </div>
                <div>
                  <p className="section-label">Pace rata-rata</p>
                  <p className="metric-figure mt-1 font-bold">
                    {formatPace(data.averagePaceSecPerKm, "min/km")}
                  </p>
                </div>
              </div>
            </Panel>

            <Panel className="lg:col-span-2">
              <h2 className="text-lg font-bold">Pencapaian pribadi</h2>
              {milestones.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--muted)]">
                  Pencapaian akan muncul setelah data lari tersinkron.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {milestones.map((m) => (
                    <li
                      key={m.label}
                      className="rounded-[1rem] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3"
                    >
                      <p className="section-label">{m.label}</p>
                      <p className="metric-figure mt-1 text-xl font-bold">
                        {m.value}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Lari terbaru</h2>
              <Link
                href="/activities"
                className="text-sm font-semibold text-[var(--accent)]"
              >
                Aktivitas Saya
              </Link>
            </div>
            {data.recentActivities.length === 0 ? (
              <EmptyState
                title="Belum ada data lari"
                body="Hubungkan Garmin di Profil & Pengaturan, lalu sinkronkan. Aktivitas Anda akan muncul di sini."
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {data.recentActivities.slice(0, 4).map((a) => (
                  <RunCard
                    key={a._id}
                    id={a._id}
                    name={a.activityName}
                    startedAt={a.startedAt}
                    distanceMeters={a.distanceMeters}
                    durationSeconds={a.durationSeconds}
                    averagePaceSecPerKm={a.averagePaceSecPerKm}
                    averageHeartRateBpm={a.averageHeartRateBpm}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}
