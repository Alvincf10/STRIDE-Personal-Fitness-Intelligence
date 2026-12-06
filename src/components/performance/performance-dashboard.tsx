"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  DualLoadChart,
  MetricLineChart,
} from "@/components/charts/metric-line-chart";
import type {
  AerobicEfficiency,
  Baseline,
  Decoupling,
  Dna,
  HrZones,
  MultiSport,
  PacePoint,
  PerfOverview,
  TrainingLoad,
  Vo2,
} from "@/components/performance/types";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  Panel,
} from "@/components/shared/ui";
import {
  apiSend,
  invalidateApi,
  peekApiCache,
} from "@/lib/client/api";
import { loadParallel } from "@/lib/client/load-parallel";
import { useLocale } from "@/lib/i18n";
import {
  formatDistance,
  formatDuration,
  formatPace,
} from "@/lib/utils/units";

const PERF_WEEKLY = "/api/v1/analytics/weekly";
const PERF_MONTHLY = "/api/v1/analytics/monthly";

export function PerformanceDashboard() {
  const { locale, performance: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";

  const [weekly, setWeekly] = useState<PerfOverview | null>(
    () => peekApiCache<PerfOverview>(PERF_WEEKLY) ?? null
  );
  const [monthly, setMonthly] = useState<PerfOverview | null>(
    () => peekApiCache<PerfOverview>(PERF_MONTHLY) ?? null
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
    () => peekApiCache<HrZones>("/api/v1/performance/hr-zones?days=28") ?? null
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
      peekApiCache<Decoupling>("/api/v1/performance/decoupling?days=28") ?? null
  );
  const [multiSport, setMultiSport] = useState<MultiSport | null>(
    () =>
      peekApiCache<MultiSport>("/api/v1/multi-sport/overview?days=90") ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(
    () =>
      peekApiCache(PERF_WEEKLY) === undefined ||
      peekApiCache(PERF_MONTHLY) === undefined
  );
  const [busy, setBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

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
            setWeekly(w as PerfOverview);
            setLoading(false);
          },
        },
        {
          path: PERF_MONTHLY,
          apply: (m) => {
            setMonthly(m as PerfOverview);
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
          apply: (z) => setHrZones(z as HrZones),
        },
        {
          path: "/api/v1/performance/aerobic-efficiency?days=28",
          apply: (e) => setEfficiency(e as AerobicEfficiency),
        },
        {
          path: "/api/v1/performance/training-load?days=42",
          apply: (tl) => setTrainingLoad(tl as TrainingLoad),
        },
        {
          path: "/api/v1/performance/decoupling?days=28",
          apply: (d) => setDecoupling(d as Decoupling),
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

  const vo2Points = useMemo(
    () =>
      (vo2?.points ?? [])
        .filter((p) => typeof p.vo2Max === "number")
        .map((p) => ({ date: p.date, vo2Max: p.vo2Max as number })),
    [vo2]
  );
  const currentVo2 = vo2Points.length
    ? vo2Points[vo2Points.length - 1].vo2Max
    : null;
  const vo2Delta =
    vo2Points.length >= 2
      ? currentVo2! - vo2Points[0].vo2Max
      : null;
  const vo2Baseline = baselines.find((b) =>
    /vo2/i.test(b.metric)
  );

  const bestPace = useMemo(() => {
    const eligible = pace.filter(
      (p) =>
        typeof p.averagePaceSecPerKm === "number" &&
        Number.isFinite(p.averagePaceSecPerKm)
    );
    if (!eligible.length) return null;
    return eligible.reduce((best, p) =>
      (p.averagePaceSecPerKm as number) < (best.averagePaceSecPerKm as number)
        ? p
        : best
    );
  }, [pace]);

  async function recalculate() {
    setBusy(true);
    try {
      await apiSend("/api/v1/baseline/recalculate", "POST");
      await load({ bustCache: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadError);
    } finally {
      setBusy(false);
    }
  }

  async function refreshDerived() {
    setBusy(true);
    try {
      await apiSend("/api/v1/calculations/recalculate", "POST");
      await load({ bustCache: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadError);
    } finally {
      setBusy(false);
    }
  }

  if (loading && !(weekly && monthly)) {
    return <LoadingState label={t.loading} />;
  }
  if (error && !(weekly && monthly)) {
    return <ErrorState message={error} />;
  }
  if (!weekly || !monthly) return null;

  const loadSeries =
    trainingLoad?.daily
      ?.filter((d) => d.acuteLoad > 0 || d.chronicLoad > 0)
      .slice(-28)
      .map((d) => ({
        label: d.date.slice(5),
        atl: d.acuteLoad,
        ctl: d.chronicLoad,
      })) ?? [];

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="type-display text-[var(--text)]">{t.pageTitle}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            {t.pageDescription}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button variant="ghost" onClick={refreshDerived} disabled={busy}>
            {busy ? t.refreshing : t.refreshDerived}
          </Button>
          <Button onClick={recalculate} disabled={busy}>
            {busy ? t.refreshing : t.recalculateBaselines}
          </Button>
        </div>
      </header>

      {/* Overview */}
      <section>
        <h2 className="mb-3 text-lg font-bold">{t.overview}</h2>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
          <MetricCard
            label={`${t.thisWeek} · ${t.distance}`}
            value={formatDistance(weekly.totalDistanceMeters, "km")}
            size="lg"
          />
          <MetricCard
            label={`${t.last30Days} · ${t.distance}`}
            value={formatDistance(monthly.totalDistanceMeters, "km")}
          />
          <MetricCard
            label={t.vo2Current}
            value={currentVo2 != null ? String(currentVo2) : t.unavailable}
          />
          <MetricCard
            label={t.trainingLoad7d}
            value={
              trainingLoad?.available
                ? String(trainingLoad.volume.last7Days.strideEstimatedLoad)
                : t.unavailable
            }
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MetricCard
            label={`${t.thisWeek} · ${t.runs}`}
            value={String(weekly.activityCount)}
          />
          <MetricCard
            label={`${t.thisWeek} · ${t.averagePace}`}
            value={formatPace(weekly.averagePaceSecPerKm, "min/km")}
          />
          <MetricCard
            label={`${t.last30Days} · ${t.runs}`}
            value={String(monthly.activityCount)}
          />
          <MetricCard
            label={t.bestComparablePace}
            value={
              bestPace
                ? formatPace(bestPace.averagePaceSecPerKm, "min/km")
                : t.unavailable
            }
            hint={
              bestPace
                ? `${formatDistance(bestPace.distanceMeters, "km")} · ${new Date(bestPace.startedAt).toLocaleDateString(dateLocale)}`
                : undefined
            }
          />
        </div>
      </section>

      {/* VO2 */}
      <Panel hero>
        <h2 className="text-lg font-bold">{t.vo2Analysis}</h2>
        {!vo2?.available || !vo2Points.length ? (
          <p className="mt-3 text-sm text-[var(--muted)]">{t.vo2Empty}</p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <MetricCard label={t.vo2Current} value={String(currentVo2)} size="lg" />
              <MetricCard
                label={t.vo2Change}
                value={
                  vo2Delta != null
                    ? `${vo2Delta > 0 ? "+" : ""}${vo2Delta.toFixed(1)}`
                    : t.unavailable
                }
              />
              <MetricCard
                label={t.vo2Baseline}
                value={
                  vo2Baseline
                    ? `${vo2Baseline.value.toFixed(1)} ${vo2Baseline.unit}`
                    : t.unavailable
                }
              />
            </div>
            <div className="mt-4">
              <MetricLineChart
                area
                data={vo2Points.map((p) => ({
                  label: p.date.slice(5),
                  value: p.vo2Max,
                }))}
              />
            </div>
          </>
        )}
      </Panel>

      {/* Pace */}
      <Panel>
        <h2 className="text-lg font-bold">{t.paceProgression}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">{t.paceNote}</p>
        {pace.length === 0 ? (
          <div className="mt-3">
            <EmptyState title={t.paceEmpty} body={t.paceNote} />
          </div>
        ) : (
          <>
            <div className="mt-4">
              <MetricLineChart
                data={pace.map((p) => ({
                  label: new Date(p.startedAt).toLocaleDateString(dateLocale, {
                    day: "numeric",
                    month: "short",
                  }),
                  value: p.averagePaceSecPerKm ?? null,
                }))}
                valueFormatter={(n) => formatPace(n, "min/km")}
              />
            </div>
            <ul className="mt-4 max-h-56 space-y-2 overflow-y-auto">
              {pace.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                >
                  <span>
                    {new Date(p.startedAt).toLocaleDateString(dateLocale)}
                  </span>
                  <span className="metric-figure whitespace-nowrap font-semibold">
                    {formatPace(p.averagePaceSecPerKm, "min/km")} ·{" "}
                    {formatDistance(p.distanceMeters, "km")}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      {/* Personal records — honest empty / comparable best only */}
      <Panel>
        <h2 className="text-lg font-bold">{t.personalRecords}</h2>
        <EmptyState
          title={t.personalRecords}
          body={t.personalRecordsEmpty}
        />
        {bestPace ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            {t.bestComparablePace}:{" "}
            <span className="metric-figure font-semibold text-[var(--text)]">
              {formatPace(bestPace.averagePaceSecPerKm, "min/km")}
            </span>{" "}
            · {formatDistance(bestPace.distanceMeters, "km")} ·{" "}
            {new Date(bestPace.startedAt).toLocaleDateString(dateLocale)}
          </p>
        ) : null}
      </Panel>

      {/* Training load */}
      <Panel hero>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">{t.trainingLoad}</h2>
          {trainingLoad ? (
            <>
              <Badge tone="accent">{trainingLoad.status}</Badge>
              <Badge>
                {trainingLoad.windowDays} {t.days}
              </Badge>
            </>
          ) : null}
        </div>
        {trainingLoad ? (
          <p className="mt-2 text-sm text-[var(--muted)]">
            {trainingLoad.explanation}
          </p>
        ) : null}
        {!trainingLoad?.available ? (
          <div className="mt-3">
            <EmptyState title={t.loadEmpty} body={t.loadEmpty} />
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
              <MetricCard
                label={t.atl}
                value={trainingLoad.impulseResponse.acuteLoad.toFixed(1)}
                hint={t.atlHint}
              />
              <MetricCard
                label={t.ctl}
                value={trainingLoad.impulseResponse.chronicLoad.toFixed(1)}
                hint={t.ctlHint}
              />
              <MetricCard
                label={t.formScore}
                value={trainingLoad.impulseResponse.formScore.toFixed(1)}
                hint={t.formHint}
                size="lg"
              />
              <MetricCard
                label={t.trainingLoad7d}
                value={String(
                  trainingLoad.volume.last7Days.strideEstimatedLoad
                )}
              />
            </div>
            <div className="mt-4">
              <p className="section-label mb-2">{t.loadTrend}</p>
              <DualLoadChart
                data={loadSeries}
                atlLabel={t.atl}
                ctlLabel={t.ctl}
              />
            </div>
            <p className="mt-3 text-sm">
              {t.rapidChange}:{" "}
              <Badge
                tone={
                  trainingLoad.rapidChange.triggered ? "accent" : undefined
                }
              >
                {trainingLoad.rapidChange.triggered
                  ? trainingLoad.rapidChange.direction
                  : "stable"}
              </Badge>{" "}
              <span className="text-[var(--muted)]">
                {trainingLoad.rapidChange.explanation}
              </span>
            </p>
            {trainingLoad.impulseResponse.historySufficiency ? (
              <p className="mt-2 text-xs text-[var(--muted)]">
                {t.historySufficiency}:{" "}
                {trainingLoad.impulseResponse.historySufficiency.explanation}
              </p>
            ) : null}
          </>
        )}
      </Panel>

      {/* Running DNA */}
      <Panel hero>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">{t.runningDna}</h2>
          {dna?.status ? <Badge tone="accent">{dna.status}</Badge> : null}
          {dna ? (
            <Badge>
              {dna.windowDays} {t.days}
            </Badge>
          ) : null}
        </div>
        {!dna?.dimensions?.length ? (
          <p className="mt-3 text-sm text-[var(--muted)]">{t.dnaEmpty}</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {dna.explanation ?? dna.methodology}
            </p>
            {dna.stabilityNote ? (
              <p className="mt-1 text-xs text-[var(--muted)]">
                {dna.stabilityNote}
              </p>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
              {dna.dimensions.map((dim) => (
                <div
                  key={dim.dimension}
                  className="min-w-0 rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/50 p-3"
                >
                  <p className="section-label truncate">
                    {dim.dimension.replaceAll("_", " ")}
                  </p>
                  <p className="metric-figure mt-2 text-3xl font-extrabold text-[var(--accent)]">
                    {dim.score}
                  </p>
                  <p className="mt-2 text-xs leading-snug text-[var(--muted)]">
                    {dim.evidence}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </Panel>

      {/* Baselines */}
      <Panel>
        <h2 className="text-lg font-bold">{t.baselines}</h2>
        {!baselines.length ? (
          <div className="mt-3">
            <EmptyState title={t.baselinesEmpty} body={t.baselinesEmpty} />
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {baselines.map((b) => (
              <li
                key={b._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {b.metric.replaceAll("_", " ")}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {b.method} · n={b.sampleCount} ·{" "}
                    {new Date(b.generatedAt).toLocaleString(dateLocale)}
                  </p>
                </div>
                <span className="metric-figure whitespace-nowrap text-lg font-bold">
                  {b.value.toFixed(1)} {b.unit}
                </span>
              </li>
            ))}
          </ul>
        )}
        {history.length ? (
          <div className="mt-5">
            <h3 className="text-sm font-bold">{t.baselineHistory}</h3>
            <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto">
              {history.map((h) => (
                <li
                  key={h._id}
                  className="flex flex-wrap justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-3 py-2 text-xs"
                >
                  <span>
                    {h.metric} ·{" "}
                    {new Date(h.generatedAt).toLocaleDateString(dateLocale)}
                  </span>
                  <span className="metric-figure font-semibold">
                    {h.value.toFixed(1)} {h.unit}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Panel>

      {/* Advanced */}
      <Panel>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 text-left"
          onClick={() => setAdvancedOpen((v) => !v)}
          aria-expanded={advancedOpen}
        >
          <h2 className="text-lg font-bold">
            {advancedOpen ? t.hideAdvanced : t.advanced}
          </h2>
          <ChevronDown
            className={`h-5 w-5 transition ${advancedOpen ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        {advancedOpen ? (
          <div className="mt-4 space-y-5">
            {hrZones ? (
              <div>
                <h3 className="font-bold">{t.hrZones}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {hrZones.explanation}
                </p>
                {hrZones.available && hrZones.distribution ? (
                  <div className="mt-3 grid grid-cols-5 gap-2">
                    {(["z1", "z2", "z3", "z4", "z5"] as const).map((key) => (
                      <div
                        key={key}
                        className="min-w-0 rounded-[1rem] border border-[var(--border)] p-2"
                      >
                        <p className="section-label">{key.toUpperCase()}</p>
                        <p className="metric-figure mt-1 text-lg font-extrabold text-[var(--accent)] sm:text-2xl">
                          {hrZones.distribution!.percents[key]}%
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[var(--muted)]">
                    {t.unavailable}
                  </p>
                )}
              </div>
            ) : null}

            {efficiency ? (
              <div>
                <h3 className="font-bold">{t.aerobicEfficiency}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {efficiency.explanation}
                </p>
                <ul className="mt-3 space-y-2">
                  {efficiency.comparisons
                    .filter((c) => c.current.sampleCount > 0)
                    .map((c) => (
                      <li
                        key={c.band}
                        className="rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                      >
                        <p className="font-semibold uppercase">{c.band}</p>
                        <p className="metric-figure mt-1 font-bold">
                          {formatPace(
                            c.current.medianPaceSecPerKm ?? undefined,
                            "min/km"
                          )}
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          {c.note}
                        </p>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}

            {decoupling ? (
              <div>
                <h3 className="font-bold">{t.decoupling}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {decoupling.explanation}
                </p>
                <ul className="mt-3 space-y-2">
                  {decoupling.sessions
                    .filter((s) => s.eligible)
                    .slice(0, 8)
                    .map((s) => (
                      <li
                        key={s.activityId}
                        className="rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-semibold">
                            {s.activityName ?? "Run"} ·{" "}
                            {new Date(s.startedAt).toLocaleDateString(
                              dateLocale
                            )}
                          </span>
                          <Badge tone="accent">
                            {s.decouplingPercent != null
                              ? `${s.decouplingPercent}%`
                              : t.unavailable}
                          </Badge>
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}

            {multiSport?.sports?.length ? (
              <div>
                <h3 className="font-bold">{t.multiSport}</h3>
                <ul className="mt-3 space-y-2">
                  {multiSport.sports.map((s) => (
                    <li
                      key={s.activityType}
                      className="flex flex-wrap justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
                    >
                      <span className="font-semibold">{s.activityType}</span>
                      <span className="metric-figure text-[var(--muted)]">
                        {s.count} · {formatDuration(s.totalDurationSeconds)} ·{" "}
                        {formatDistance(s.totalDistanceMeters, "km")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
