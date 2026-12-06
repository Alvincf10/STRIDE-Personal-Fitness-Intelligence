"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  PageHeader,
  Panel,
} from "@/components/shared/ui";
import { apiSend, invalidateApi, peekApiCache } from "@/lib/client/api";
import { loadParallel } from "@/lib/client/load-parallel";
import { formatDistance, formatDuration, formatPace } from "@/lib/utils/units";

type Overview = {
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  activityCount: number;
  averagePaceSecPerKm?: number;
};

type PacePoint = {
  id: string;
  startedAt: string;
  averagePaceSecPerKm?: number;
  distanceMeters?: number;
};

type Vo2 = { available: boolean; points: Array<{ date: string; vo2Max?: number }> };

type Dna = {
  available?: boolean;
  status?: string;
  calculationVersion: string;
  windowDays: number;
  methodology: string;
  stabilityNote?: string;
  explanation?: string;
  coverage?: {
    runCount: number;
    uniqueDays: number;
    minimumRuns: number;
    minimumDays: number;
  };
  dimensions: Array<{
    dimension: string;
    score: number;
    evidence: string;
  }>;
};

type Baseline = {
  _id: string;
  metric: string;
  value: number;
  unit: string;
  sampleCount: number;
  method: string;
  generatedAt: string;
  calculationVersion: string;
};

type HrZones = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  limitations: string[];
  windowDays: number;
  eligibleActivityCount: number;
  ineligibleActivityCount: number;
  explanation: string;
  zone2: { seconds: number; percent: number; eligibleActivityCount: number } | null;
  distribution: {
    seconds: { z1: number; z2: number; z3: number; z4: number; z5: number };
    percents: { z1: number; z2: number; z3: number; z4: number; z5: number };
    totalSeconds: number;
  } | null;
};

type AerobicEfficiency = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  limitations: string[];
  windowDays: number;
  qualifyingActivityCount: number;
  explanation: string;
  comparisons: Array<{
    band: string;
    paceDeltaSecPerKm: number | null;
    note: string;
    current: {
      sampleCount: number;
      medianPaceSecPerKm: number | null;
    };
  }>;
};

type TrainingLoad = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  label: string;
  limitations: string[];
  windowDays: number;
  explanation: string;
  volume: {
    last7Days: {
      durationSeconds: number;
      distanceMeters: number;
      strideEstimatedLoad: number;
    };
    last28Days: {
      durationSeconds: number;
      distanceMeters: number;
      strideEstimatedLoad: number;
    };
    previous7Days: { strideEstimatedLoad: number };
  };
  impulseResponse: {
    acuteLoad: number;
    chronicLoad: number;
    formScore: number;
    acuteChronicRatio: number | null;
    note: string;
    historySufficiency?: {
      daysWithLoad: number;
      acute: string;
      chronic: string;
      form: string;
      explanation: string;
    };
  };
  thresholds?: {
    atlTauDays: number;
    ctlTauDays: number;
    minDaysWithLoadForAtl?: number;
    minDaysWithLoadForCtl?: number;
    minDaysWithLoadForForm?: number;
  };
  historicalRange: {
    current7DayPercentile: number | null;
    min7: number | null;
    max7: number | null;
    median7: number | null;
  };
  rapidChange: {
    triggered: boolean;
    direction: string;
    changeFraction: number | null;
    explanation: string;
    recent7DayLoad: number;
    previous7DayLoad: number;
  };
  coverage: {
    withStrideLoad: number;
    withoutStrideLoad: number;
    withGarminTeOrLoad: number;
  };
  daily: Array<{
    date: string;
    activityCount: number;
    durationSeconds: number;
    distanceMeters: number;
    strideEstimatedLoad: number | null;
    acuteLoad: number;
    chronicLoad: number;
    formScore: number;
    garminAerobicTeMax: number | null;
  }>;
  recentActivities: Array<{
    id: string;
    activityName?: string;
    startedAt: string;
    strideEstimatedLoad: number | null;
    missingHrReason: string | null;
    garmin: {
      aerobicTrainingEffect: number | null;
      anaerobicTrainingEffect: number | null;
      trainingEffectLabel: string | null;
      garminTrainingLoad: number | null;
    };
  }>;
};

type Decoupling = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  limitations: string[];
  windowDays: number;
  explanation: string;
  eligibleCount: number;
  ineligibleCount: number;
  sessions: Array<{
    activityId: string;
    activityName?: string;
    startedAt: string;
    eligible: boolean;
    ineligibleReason: string | null;
    decouplingPercent: number | null;
    firstHalf: { meanHr: number | null; meanPaceSecPerKm: number | null };
    secondHalf: { meanHr: number | null; meanPaceSecPerKm: number | null };
    sampleCoverage: { pairedSamples: number; usedSamples: number };
  }>;
};

type MultiSport = {
  available: boolean;
  status: string;
  explanation: string;
  sports: Array<{
    activityType: string;
    count: number;
    totalDurationSeconds: number;
    totalDistanceMeters: number;
  }>;
};

const PERF_WEEKLY = "/api/v1/analytics/weekly";
const PERF_MONTHLY = "/api/v1/analytics/monthly";

export default function PerformancePage() {
  const [weekly, setWeekly] = useState<Overview | null>(
    () => peekApiCache<Overview>(PERF_WEEKLY) ?? null
  );
  const [monthly, setMonthly] = useState<Overview | null>(
    () => peekApiCache<Overview>(PERF_MONTHLY) ?? null
  );
  const [pace, setPace] = useState<PacePoint[]>(
    () => peekApiCache<PacePoint[]>("/api/v1/analytics/pace") ?? []
  );
  const [vo2, setVo2] = useState<Vo2 | null>(
    () => peekApiCache<Vo2>("/api/v1/analytics/vo2max") ?? null
  );
  const [dna, setDna] = useState<Dna | null>(
    () => peekApiCache<Dna>("/api/v1/running-dna") ?? null
  );
  const [baselines, setBaselines] = useState<Baseline[]>(
    () => peekApiCache<Baseline[]>("/api/v1/baseline") ?? []
  );
  const [history, setHistory] = useState<Baseline[]>(
    () => peekApiCache<Baseline[]>("/api/v1/baseline/history?limit=30") ?? []
  );
  const [hrZones, setHrZones] = useState<HrZones | null>(
    () =>
      peekApiCache<HrZones>("/api/v1/performance/hr-zones?days=28") ?? null
  );
  const [efficiency, setEfficiency] = useState<AerobicEfficiency | null>(
    () =>
      peekApiCache<AerobicEfficiency>(
        "/api/v1/performance/aerobic-efficiency?days=28"
      ) ?? null
  );
  const [trainingLoad, setTrainingLoad] = useState<TrainingLoad | null>(
    () =>
      peekApiCache<TrainingLoad>(
        "/api/v1/performance/training-load?days=42"
      ) ?? null
  );
  const [decoupling, setDecoupling] = useState<Decoupling | null>(
    () =>
      peekApiCache<Decoupling>("/api/v1/performance/decoupling?days=28") ??
      null
  );
  const [multiSport, setMultiSport] = useState<MultiSport | null>(
    () =>
      peekApiCache<MultiSport>("/api/v1/multi-sport/overview?days=90") ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(
    () =>
      peekApiCache<Overview>(PERF_WEEKLY) === undefined ||
      peekApiCache<Overview>(PERF_MONTHLY) === undefined
  );
  const [busy, setBusy] = useState(false);

  async function load(opts?: { bustCache?: boolean }) {
    if (opts?.bustCache) {
      invalidateApi("/api/v1/");
      setLoading(true);
    }
    setError(null);

    await loadParallel(
      [
        {
          path: PERF_WEEKLY,
          apply: (w) => {
            setWeekly(w as Overview);
            setLoading(false);
          },
        },
        {
          path: PERF_MONTHLY,
          apply: (m) => {
            setMonthly(m as Overview);
            setLoading(false);
          },
        },
        {
          path: "/api/v1/analytics/pace",
          apply: (p) => setPace(p as PacePoint[]),
        },
        {
          path: "/api/v1/analytics/vo2max",
          apply: (v) => setVo2(v as Vo2),
        },
        {
          path: "/api/v1/running-dna",
          apply: (d) => setDna(d as Dna),
        },
        {
          path: "/api/v1/baseline",
          apply: (b) => setBaselines(b as Baseline[]),
        },
        {
          path: "/api/v1/baseline/history?limit=30",
          apply: (h) => setHistory(h as Baseline[]),
        },
        {
          path: "/api/v1/performance/hr-zones?days=28",
          apply: (zones) => setHrZones(zones as HrZones),
        },
        {
          path: "/api/v1/performance/aerobic-efficiency?days=28",
          apply: (eff) => setEfficiency(eff as AerobicEfficiency),
        },
        {
          path: "/api/v1/performance/training-load?days=42",
          apply: (tl) => setTrainingLoad(tl as TrainingLoad),
        },
        {
          path: "/api/v1/performance/decoupling?days=28",
          apply: (dec) => setDecoupling(dec as Decoupling),
        },
        {
          path: "/api/v1/multi-sport/overview?days=90",
          apply: (ms) => setMultiSport(ms as MultiSport),
        },
      ],
      {
        onError: (err) => {
          if (
            peekApiCache(PERF_WEEKLY) === undefined &&
            peekApiCache(PERF_MONTHLY) === undefined
          ) {
            setError(err.message);
          }
        },
      }
    );
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function recalculate() {
    setBusy(true);
    try {
      await apiSend("/api/v1/baseline/recalculate", "POST");
      await load({ bustCache: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Penghitungan ulang baseline gagal");
    } finally {
      setBusy(false);
    }
  }

  async function refreshDerived() {
    setBusy(true);
    try {
      await apiSend("/api/v1/calculations/recalculate", "POST");
      invalidateApi("/api/v1/");
      await load({ bustCache: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Pembaruan metrik turunan gagal"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Lab Performa"
        title="Running DNA & progres"
        description="Indeks deskriptif dari riwayat, baseline pribadi, volume, pace, dan VO2 Anda saat data tersedia dari Garmin."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={refreshDerived} disabled={busy} variant="ghost">
              {busy ? "Memperbarui…" : "Perbarui metrik turunan"}
            </Button>
            <Button onClick={recalculate} disabled={busy}>
              {busy ? "Menghitung ulang…" : "Hitung ulang baseline"}
            </Button>
          </div>
        }
      />
      {loading && !(weekly && monthly) ? <LoadingState /> : null}
      {error && !(weekly && monthly) ? (
        <ErrorState message={error} />
      ) : null}
      {weekly && monthly ? (
        <div className="space-y-6">
          {hrZones ? (
            <Panel hero>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">Analisis Zona HR</h2>
                <Badge tone="accent">{hrZones.status}</Badge>
                <Badge>{hrZones.windowDays} hari</Badge>
                <Badge>v{hrZones.calculationVersion}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">{hrZones.explanation}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">{hrZones.sourceLabel}</p>
              {!hrZones.available || !hrZones.distribution ? (
                <div className="mt-3">
                  <EmptyState
                    title="Durasi zona tidak tersedia"
                    body="Memerlukan hrTimeInZone_* Garmin pada aktivitas. HR rata-rata saja tidak cukup."
                  />
                </div>
              ) : (
                <>
                  <div className="mt-4 grid gap-2 sm:grid-cols-5">
                    {(["z1", "z2", "z3", "z4", "z5"] as const).map((key) => (
                      <div
                        key={key}
                        className="rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/50 p-3"
                      >
                        <p className="section-label">{key.toUpperCase()}</p>
                        <p className="metric-figure mt-2 text-2xl font-extrabold text-[var(--accent)]">
                          {hrZones.distribution!.percents[key]}%
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          {formatDuration(hrZones.distribution!.seconds[key])}
                        </p>
                      </div>
                    ))}
                  </div>
                  {hrZones.zone2 ? (
                    <p className="mt-4 text-sm">
                      Zona 2:{" "}
                      <span className="metric-figure font-semibold">
                        {hrZones.zone2.percent}%
                      </span>{" "}
                      · {formatDuration(hrZones.zone2.seconds)} dalam{" "}
                      {hrZones.zone2.eligibleActivityCount} lari yang memenuhi syarat
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    Memenuhi syarat {hrZones.eligibleActivityCount} · dikecualikan{" "}
                    {hrZones.ineligibleActivityCount}. {hrZones.limitations[0]}
                  </p>
                </>
              )}
            </Panel>
          ) : null}

          {trainingLoad ? (
            <Panel hero>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{trainingLoad.label}</h2>
                <Badge tone="accent">{trainingLoad.status}</Badge>
                <Badge>{trainingLoad.windowDays} hari</Badge>
                <Badge>Edwards</Badge>
                <Badge>Banister ATL/CTL</Badge>
                <Badge>v{trainingLoad.calculationVersion}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {trainingLoad.explanation}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {trainingLoad.sourceLabel}
              </p>
              {!trainingLoad.available ? (
                <div className="mt-3">
                  <EmptyState
                    title="Beban STRIDE tidak tersedia"
                    body="Memerlukan hrTimeInZone_* Garmin pada aktivitas lari. Durasi/jarak saja tidak digunakan untuk memperkirakan beban HR."
                  />
                </div>
              ) : (
                <>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <MetricCard
                      label="Beban STRIDE 7 hari"
                      value={String(
                        trainingLoad.volume.last7Days.strideEstimatedLoad
                      )}
                      size="lg"
                    />
                    <MetricCard
                      label="Beban STRIDE 28 hari"
                      value={String(
                        trainingLoad.volume.last28Days.strideEstimatedLoad
                      )}
                    />
                    <MetricCard
                      label="Akut (ATL)"
                      value={trainingLoad.impulseResponse.acuteLoad.toFixed(1)}
                    />
                    <MetricCard
                      label="Kronis (CTL)"
                      value={trainingLoad.impulseResponse.chronicLoad.toFixed(1)}
                    />
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <MetricCard
                      label="Kondisi (CTL−ATL)"
                      value={trainingLoad.impulseResponse.formScore.toFixed(1)}
                    />
                    <MetricCard
                      label="Jarak 7 hari"
                      value={formatDistance(
                        trainingLoad.volume.last7Days.distanceMeters,
                        "km"
                      )}
                    />
                    <MetricCard
                      label="Durasi 7 hari"
                      value={formatDuration(
                        trainingLoad.volume.last7Days.durationSeconds
                      )}
                    />
                    <MetricCard
                      label="Persentil riwayat pribadi"
                      value={
                        trainingLoad.historicalRange.current7DayPercentile !=
                        null
                          ? `${trainingLoad.historicalRange.current7DayPercentile}`
                          : "tidak tersedia"
                      }
                    />
                  </div>
                  <p className="mt-3 text-sm">
                    Perubahan cepat:{" "}
                    <Badge
                      tone={
                        trainingLoad.rapidChange.triggered ? "accent" : undefined
                      }
                    >
                      {trainingLoad.rapidChange.triggered
                        ? trainingLoad.rapidChange.direction
                        : "stabil"}
                    </Badge>{" "}
                    <span className="text-[var(--muted)]">
                      {trainingLoad.rapidChange.explanation}
                    </span>
                  </p>
                  {trainingLoad.impulseResponse.acuteChronicRatio != null ? (
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      Akut:kronis ={" "}
                      {trainingLoad.impulseResponse.acuteChronicRatio} —{" "}
                      {trainingLoad.impulseResponse.note}
                    </p>
                  ) : null}
                  {trainingLoad.impulseResponse.historySufficiency ? (
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      Riwayat:{" "}
                      <Badge
                        tone={
                          trainingLoad.impulseResponse.historySufficiency
                            .form === "sufficient"
                            ? "accent"
                            : "warning"
                        }
                      >
                        kondisi{" "}
                        {
                          trainingLoad.impulseResponse.historySufficiency.form
                        }
                      </Badge>{" "}
                      {
                        trainingLoad.impulseResponse.historySufficiency
                          .daysWithLoad
                      }
                      /
                      {trainingLoad.thresholds?.minDaysWithLoadForForm ?? 28}{" "}
                      hari berbeban. ATL τ=
                      {trainingLoad.thresholds?.atlTauDays ?? 7} hari, CTL τ=
                      {trainingLoad.thresholds?.ctlTauDays ?? 42} hari.
                    </p>
                  ) : null}
                  <ul className="mt-4 max-h-56 space-y-2 overflow-y-auto">
                    {[...trainingLoad.daily]
                      .reverse()
                      .filter((d) => d.activityCount > 0 || d.strideEstimatedLoad)
                      .slice(0, 14)
                      .map((d) => (
                        <li
                          key={d.date}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-2 text-xs"
                        >
                          <span>
                            {d.date} · {d.activityCount} lari
                            {d.garminAerobicTeMax != null
                              ? ` · Garmin TE ${d.garminAerobicTeMax}`
                              : ""}
                          </span>
                          <span className="metric-figure font-semibold">
                            beban{" "}
                            {d.strideEstimatedLoad != null
                              ? d.strideEstimatedLoad
                              : "—"}{" "}
                            · ATL {d.acuteLoad.toFixed(1)} · CTL{" "}
                            {d.chronicLoad.toFixed(1)}
                          </span>
                        </li>
                      ))}
                  </ul>
                  <ul className="mt-3 space-y-2">
                    {trainingLoad.recentActivities.slice(0, 6).map((a) => (
                      <li
                        key={a.id}
                        className="rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold">
                            {a.activityName ?? "Lari"} ·{" "}
                            {new Date(a.startedAt).toLocaleDateString("id-ID")}
                          </p>
                          <Badge>
                            STRIDE{" "}
                            {a.strideEstimatedLoad != null
                              ? a.strideEstimatedLoad
                              : "tidak tersedia"}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          TE aerobik Garmin{" "}
                          {a.garmin.aerobicTrainingEffect ?? "tidak tersedia"}
                          {a.garmin.trainingEffectLabel
                            ? ` (${a.garmin.trainingEffectLabel})`
                            : ""}
                          {a.garmin.garminTrainingLoad != null
                            ? ` · Beban Garmin ${a.garmin.garminTrainingLoad}`
                            : " · Garmin Training Load tidak ada dalam payload"}
                          {a.missingHrReason ? ` · ${a.missingHrReason}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="mt-3 text-xs text-[var(--muted)]">
                {trainingLoad.limitations[0]} Lari dengan beban zona:{" "}
                {trainingLoad.coverage.withStrideLoad}; dikecualikan:{" "}
                {trainingLoad.coverage.withoutStrideLoad}.
              </p>
            </Panel>
          ) : null}

          {efficiency ? (
            <Panel>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">Efisiensi Aerobik</h2>
                <Badge tone="accent">{efficiency.status}</Badge>
                <Badge>{efficiency.windowDays} hari</Badge>
                <Badge>{efficiency.method}</Badge>
                <Badge>v{efficiency.calculationVersion}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">{efficiency.explanation}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">{efficiency.sourceLabel}</p>
              {!efficiency.available ? (
                <div className="mt-3">
                  <EmptyState
                    title="Upaya yang dapat dibandingkan belum cukup"
                    body="Memerlukan beberapa lari ≥ 3 km dengan HR rata-rata."
                  />
                </div>
              ) : (
                <ul className="mt-4 space-y-2">
                  {efficiency.comparisons
                    .filter((c) => c.current.sampleCount > 0)
                    .map((c) => (
                      <li
                        key={c.band}
                        className="rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold uppercase">{c.band}</p>
                          <Badge>{c.current.sampleCount} lari</Badge>
                        </div>
                        <p className="metric-figure mt-2 text-lg font-bold">
                          {formatPace(c.current.medianPaceSecPerKm ?? undefined, "min/km")}
                          {c.paceDeltaSecPerKm != null
                            ? ` · Δ ${c.paceDeltaSecPerKm > 0 ? "+" : ""}${c.paceDeltaSecPerKm.toFixed(0)}s/km`
                            : ""}
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted)]">{c.note}</p>
                      </li>
                    ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-[var(--muted)]">
                {efficiency.limitations[0]} Lari yang memenuhi syarat:{" "}
                {efficiency.qualifyingActivityCount}.
              </p>
            </Panel>
          ) : null}

          {decoupling ? (
            <Panel>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">Decoupling Aerobik</h2>
                <Badge tone="accent">{decoupling.status}</Badge>
                <Badge>{decoupling.windowDays} hari</Badge>
                <Badge>{decoupling.method}</Badge>
                <Badge>v{decoupling.calculationVersion}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {decoupling.explanation}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {decoupling.sourceLabel}
              </p>
              {!decoupling.available ? (
                <div className="mt-3">
                  <EmptyState
                    title="Tidak ada sesi yang memenuhi syarat"
                    body="Memerlukan lari berkelanjutan dengan sampel grafik HR+pace berpasangan (bukan rata-rata seluruh lari)."
                  />
                </div>
              ) : (
                <ul className="mt-4 space-y-2">
                  {decoupling.sessions
                    .filter((s) => s.eligible)
                    .map((s) => (
                      <li
                        key={s.activityId}
                        className="rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold">
                            {s.activityName ?? "Lari"} ·{" "}
                            {new Date(s.startedAt).toLocaleDateString("id-ID")}
                          </p>
                          <Badge tone="accent">
                            {s.decouplingPercent != null
                              ? `${s.decouplingPercent}%`
                              : "tidak tersedia"}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          Paruh pertama HR {s.firstHalf.meanHr ?? "—"} · pace{" "}
                          {formatPace(
                            s.firstHalf.meanPaceSecPerKm ?? undefined,
                            "min/km"
                          )}{" "}
                          → paruh kedua HR {s.secondHalf.meanHr ?? "—"} · pace{" "}
                          {formatPace(
                            s.secondHalf.meanPaceSecPerKm ?? undefined,
                            "min/km"
                          )}{" "}
                          · sampel {s.sampleCoverage.usedSamples}
                        </p>
                      </li>
                    ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-[var(--muted)]">
                Memenuhi syarat {decoupling.eligibleCount} · dikecualikan{" "}
                {decoupling.ineligibleCount}. {decoupling.limitations[0]}
              </p>
            </Panel>
          ) : null}

          {multiSport ? (
            <Panel>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">Kombinasi multi-olahraga</h2>
                <Badge tone="accent">{multiSport.status}</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {multiSport.explanation}
              </p>
              <ul className="mt-4 space-y-2">
                {multiSport.sports.map((s) => (
                  <li
                    key={s.activityType}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                  >
                    <span className="font-semibold">{s.activityType}</span>
                    <span className="metric-figure text-[var(--muted)]">
                      {s.count} · {formatDuration(s.totalDurationSeconds)} ·{" "}
                      {formatDistance(s.totalDistanceMeters, "km")}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {dna ? (
            <Panel hero>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">Running DNA</h2>
                <Badge>rentang {dna.windowDays} hari</Badge>
                <Badge tone="accent">v{dna.calculationVersion}</Badge>
                {dna.status ? (
                  <Badge
                    tone={
                      dna.status === "ready"
                        ? "accent"
                        : dna.status === "limited"
                          ? "warning"
                          : "warning"
                    }
                  >
                    {dna.status}
                  </Badge>
                ) : null}
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {dna.explanation ?? dna.methodology}
              </p>
              {dna.stabilityNote ? (
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {dna.stabilityNote}
                </p>
              ) : null}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {dna.dimensions.map((dim) => (
                  <div
                    key={dim.dimension}
                    className="rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/50 p-3"
                  >
                    <p className="section-label">{dim.dimension.replaceAll("_", " ")}</p>
                    <p className="metric-figure mt-2 text-3xl font-extrabold text-[var(--accent)]">
                      {dim.score}
                    </p>
                    <p className="mt-2 text-xs text-[var(--muted)]">{dim.evidence}</p>
                  </div>
                ))}
              </div>
            </Panel>
          ) : null}

          <Panel>
            <h2 className="text-lg font-bold">Baseline pribadi</h2>
            {!baselines.length ? (
              <div className="mt-3">
                <EmptyState
                  title="Belum ada baseline"
                  body="Sinkronkan data kesehatan + aktivitas, lalu hitung ulang. Setiap metrik memerlukan sampel yang cukup."
                />
              </div>
            ) : (
              <ul className="mt-4 space-y-2">
                {baselines.map((b) => (
                  <li
                    key={b._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold">{b.metric.replaceAll("_", " ")}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {b.method} · n={b.sampleCount} ·{" "}
                        {new Date(b.generatedAt).toLocaleString("id-ID")}
                      </p>
                    </div>
                    <span className="metric-figure text-lg font-bold">
                      {b.value.toFixed(1)} {b.unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <h2 className="text-lg font-bold">Riwayat baseline</h2>
            {!history.length ? (
              <p className="mt-2 text-sm text-[var(--muted)]">
                Hasil penghitungan ulang akan tersimpan di sini agar Anda dapat melihat perubahannya dari waktu ke waktu.
              </p>
            ) : (
              <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto">
                {history.map((h) => (
                  <li
                    key={h._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-2 text-xs"
                  >
                    <span>
                      {h.metric} · {new Date(h.generatedAt).toLocaleDateString("id-ID")}
                    </span>
                    <span className="metric-figure font-semibold">
                      {h.value.toFixed(1)} {h.unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <section>
            <h2 className="mb-3 text-lg font-bold">Minggu ini</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Jarak"
                value={formatDistance(weekly.totalDistanceMeters, "km")}
                size="lg"
              />
              <MetricCard
                label="Durasi"
                value={formatDuration(weekly.totalDurationSeconds)}
              />
              <MetricCard label="Lari" value={String(weekly.activityCount)} />
              <MetricCard
                label="Pace rata-rata"
                value={formatPace(weekly.averagePaceSecPerKm, "min/km")}
              />
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-bold">30 hari terakhir</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Jarak"
                value={formatDistance(monthly.totalDistanceMeters, "km")}
              />
              <MetricCard
                label="Durasi"
                value={formatDuration(monthly.totalDurationSeconds)}
              />
              <MetricCard label="Lari" value={String(monthly.activityCount)} />
              <MetricCard
                label="Pace rata-rata"
                value={formatPace(monthly.averagePaceSecPerKm, "min/km")}
              />
            </div>
          </section>

          <Panel>
            <h2 className="text-lg font-bold">Progres pace</h2>
            {pace.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="Sesi yang dapat dibandingkan belum cukup"
                  body="Progres pace menggunakan aktivitas lari minimal 3 km."
                />
              </div>
            ) : (
              <ul className="mt-4 space-y-2">
                {pace.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                  >
                    <span>{new Date(p.startedAt).toLocaleDateString("id-ID")}</span>
                    <span className="metric-figure font-semibold">
                      {formatPace(p.averagePaceSecPerKm, "min/km")} ·{" "}
                      {formatDistance(p.distanceMeters, "km")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel hero>
            <h2 className="text-lg font-bold">Tren VO2 Max</h2>
            {!vo2?.available ? (
              <p className="mt-3 text-sm text-[var(--muted)]">
                Belum tersedia hingga sinkronisasi kesehatan Garmin menyediakan nilai VO2 Max.
              </p>
            ) : (
              <ul className="mt-4 space-y-2 text-sm">
                {vo2.points.map((p) => (
                  <li key={p.date} className="flex justify-between">
                    <span>{p.date}</span>
                    <span className="metric-figure text-lg font-bold text-[var(--accent)]">
                      {p.vo2Max}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
