"use client";

import Link from "next/link";
import { DistanceTrendChart } from "@/components/charts/distance-trend";
import { MetricCarousel } from "@/components/home/metric-carousel";
import { resolveHomeNextAction } from "@/components/home/next-action";
import { WeeklyGoalPanel } from "@/components/home/weekly-goal-panel";
import { RunCard } from "@/components/running/run-card";
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
} from "@/components/shared/ui";
import { formatDistance, formatDuration } from "@/lib/utils/units";

type Overview = {
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  activityCount: number;
  averagePaceSecPerKm?: number;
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

export function MobileHome({
  username,
  now,
  loading,
  error,
  data,
  sync,
  dq,
  decision,
  decisionError,
  weeklyGoalKm,
  weekDistanceMeters,
  weekSummaryAvailable,
  load,
  recovery,
  vo2,
  hr,
}: {
  username: string;
  now: Date;
  loading: boolean;
  error: string | null;
  data: Overview | null;
  sync: { lastSuccessfulSyncAt: string | null } | null;
  dq: {
    summary: {
      activitySyncStatus: string;
      healthSyncStatus: string;
      lastActivitySyncAt: string | null;
      featuresBlocked: number;
    };
    readiness?: Array<{
      status: string;
      nextAction?: string | null;
    }>;
  } | null;
  decision: TrainingDecisionHome | null;
  decisionError: string | null;
  weeklyGoalKm: number | null;
  weekDistanceMeters: number | null;
  weekSummaryAvailable: boolean;
  load: {
    available: boolean;
    impulseResponse: { formScore: number };
  } | null;
  recovery: {
    recent: Array<{ date: string; bodyBattery?: number }>;
  } | null;
  vo2: {
    available: boolean;
    points: Array<{ date: string; vo2Max?: number }>;
  } | null;
  hr: {
    restingHeartRate: Array<{ date: string; restingHeartRateBpm?: number }>;
  } | null;
}) {
  const greeting =
    now.getHours() < 11
      ? "Selamat pagi"
      : now.getHours() < 15
        ? "Selamat siang"
        : now.getHours() < 18
          ? "Selamat sore"
          : "Selamat malam";

  const latest = data?.recentActivities[0];
  const blockedFeature = (dq?.readiness ?? []).find(
    (f) =>
      f.nextAction &&
      [
        "insufficient",
        "insufficient_data",
        "unavailable",
        "stale",
        "invalid",
        "not_synced",
        "empty",
      ].includes(f.status)
  );
  const next = resolveHomeNextAction({
    decisionStatus: decision?.status,
    featuresBlocked: dq?.summary.featuresBlocked,
    dqNextAction: blockedFeature?.nextAction,
    lastSuccessfulSyncAt: sync?.lastSuccessfulSyncAt,
    latestActivityId: latest?._id,
    latestActivityName: latest?.activityName,
  });

  const latestVo2 =
    vo2?.available && vo2.points.length
      ? vo2.points[vo2.points.length - 1]
      : null;
  const latestRhr = hr?.restingHeartRate.length
    ? [...hr.restingHeartRate]
        .reverse()
        .find((d) => d.restingHeartRateBpm != null)
    : null;
  const latestBodyBattery =
    recovery?.recent?.find((d) => typeof d.bodyBattery === "number") ?? null;

  const insufficient = decision?.status === "INSUFFICIENT_DATA";
  const decisionMissing = !decision && Boolean(decisionError);

  const metrics = [
    {
      id: "form",
      label: "STRIDE Form",
      value: load?.available
        ? load.impulseResponse.formScore.toFixed(1)
        : "Tidak tersedia",
      detail: load?.available
        ? "Form Banister dari riwayat beban"
        : "Memerlukan data lari dengan zona",
      available: Boolean(load?.available),
    },
    {
      id: "week-distance",
      label: "Jarak Mingguan",
      value: weekSummaryAvailable
        ? formatDistance(weekDistanceMeters ?? 0, "km")
        : "Tidak tersedia",
      detail: weekSummaryAvailable
        ? "7 hari terakhir · rentang Performa"
        : "Ringkasan mingguan belum dimuat",
      available: weekSummaryAvailable,
    },
    {
      id: "rhr",
      label: "HR Istirahat",
      value:
        latestRhr?.restingHeartRateBpm != null
          ? String(Math.round(latestRhr.restingHeartRateBpm))
          : "Tidak tersedia",
      unit: latestRhr?.restingHeartRateBpm != null ? "bpm" : undefined,
      detail:
        latestRhr?.restingHeartRateBpm != null
          ? latestRhr.date
          : "Menunggu sinkronisasi kesehatan",
      available: latestRhr?.restingHeartRateBpm != null,
    },
    {
      id: "body-battery",
      label: "Body Battery",
      value:
        latestBodyBattery?.bodyBattery != null
          ? String(latestBodyBattery.bodyBattery)
          : "Tidak tersedia",
      detail:
        latestBodyBattery?.bodyBattery != null
          ? `Garmin · ${latestBodyBattery.date}`
          : "Menunggu sinkronisasi kesehatan",
      available: latestBodyBattery?.bodyBattery != null,
    },
    {
      id: "vo2",
      label: "VO₂ Max",
      value:
        latestVo2?.vo2Max != null ? String(latestVo2.vo2Max) : "Tidak tersedia",
      detail:
        latestVo2?.vo2Max != null ? latestVo2.date : "Belum disediakan Garmin",
      available: latestVo2?.vo2Max != null,
    },
  ];

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="section-label">
          {now.toLocaleDateString("id-ID", {
            weekday: "short",
            month: "short",
            day: "numeric",
          })}
        </p>
        <h1 className="text-[1.65rem] font-extrabold leading-tight tracking-tight">
          {greeting}, {username}
        </h1>
        <p className="text-xs text-[var(--muted)]">
          {sync?.lastSuccessfulSyncAt
            ? `Sinkronisasi terakhir ${new Date(sync.lastSuccessfulSyncAt).toLocaleString("id-ID")}`
            : "Belum ada sinkronisasi yang berhasil"}
          {dq
            ? ` · Aktivitas ${dq.summary.activitySyncStatus} · Kesehatan ${dq.summary.healthSyncStatus}`
            : null}
        </p>
      </header>

      {loading && !data ? <LoadingState label="Memuat beranda Anda…" /> : null}
      {error && !data ? <ErrorState message={error} /> : null}

      {data ? (
        <>
          <Panel hero>
            <p className="section-label">Hari ini</p>
            {decisionMissing ? (
              <>
                <p className="mt-2 text-2xl font-extrabold leading-snug">
                  Keputusan hari ini tidak tersedia
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                  {decisionError ??
                    "Keputusan Latihan tidak dapat dimuat. Coba muat ulang Coach atau periksa Kualitas Data."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href="/coach"
                    className="pressable inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent)] px-4 text-sm font-bold text-[#07140F]"
                  >
                    Buka Coach
                  </Link>
                  <Link
                    href="/data-quality"
                    className="pressable inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-[var(--border)] px-4 text-sm font-semibold"
                  >
                    Kualitas Data
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="mt-2 text-2xl font-extrabold leading-snug">
                  {insufficient
                    ? "Belum ada rekomendasi"
                    : decision?.title ??
                      decision?.summary ??
                      "Keputusan hari ini sedang dimuat"}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                  {insufficient
                    ? decision?.description ??
                      "Data belum cukup untuk menentukan sesi secara bertanggung jawab."
                    : decision?.description ??
                      decision?.summary ??
                      "Buka Coach saat keputusan sudah siap."}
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
                    {!insufficient && decision.reasons[0] ? (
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
                <div className="mt-4">
                  <Link
                    href={insufficient ? "/data-quality" : "/coach"}
                    className="pressable inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent)] px-4 text-sm font-bold text-[#07140F]"
                  >
                    {insufficient ? "Perbaiki kualitas data" : "Buka Coach"}
                  </Link>
                </div>
              </>
            )}
          </Panel>

          {!decisionMissing &&
          next.href !== (insufficient ? "/data-quality" : "/coach") ? (
            <Panel>
              <p className="section-label">Tindakan berikutnya</p>
              <p className="mt-2 text-lg font-bold">{next.label}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">{next.detail}</p>
              <Link
                href={next.href}
                className="pressable mt-3 inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-[var(--border)] px-4 text-sm font-semibold"
              >
                Buka
              </Link>
            </Panel>
          ) : null}

          <section>
            <div className="mb-3 flex items-center justify-between gap-3 px-0">
              <h2 className="text-lg font-bold">Metrik utama</h2>
            </div>
            <MetricCarousel items={metrics} />
          </section>

          <WeeklyGoalPanel
            compact
            input={{
              weeklyDistanceGoalKm: weeklyGoalKm,
              weekDistanceMeters,
              weekSummaryAvailable,
            }}
          />

          <Panel>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="section-label">Tren</p>
                <h2 className="mt-1 text-lg font-bold">Tren jarak mingguan</h2>
              </div>
            </div>
            <DistanceTrendChart
              data={data.weeklyDistanceTrend}
              heightClass="h-36"
            />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <p className="section-label">Waktu (tampilan 28 hari)</p>
                <p className="metric-figure mt-1 text-sm font-bold">
                  {formatDuration(data.totalDurationSeconds)}
                </p>
              </div>
              <div>
                <p className="section-label">Lari (tampilan 28 hari)</p>
                <p className="metric-figure mt-1 text-sm font-bold">
                  {data.activityCount}
                </p>
              </div>
            </div>
          </Panel>

          <section>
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
                body="Sinkronkan Garmin dari Pengaturan. Aktivitas akan muncul di sini."
              />
            ) : (
              <div className="grid gap-3">
                {data.recentActivities.slice(0, 3).map((a) => (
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
          </section>
        </>
      ) : null}
    </div>
  );
}
