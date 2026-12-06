"use client";

import { useEffect, useMemo, useState } from "react";
import { MetricLineChart } from "@/components/charts/metric-line-chart";
import { Sparkline } from "@/components/home/sections/sparkline";
import type {
  EnergyTimeline,
  Movement,
  RecoveryOverview,
} from "@/components/recovery/types";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  Panel,
} from "@/components/shared/ui";
import { apiSend, peekApiCache } from "@/lib/client/api";
import { loadParallel } from "@/lib/client/load-parallel";
import { useLocale } from "@/lib/i18n";
import { formatDuration } from "@/lib/utils/units";

const RECOVERY_OVERVIEW = "/api/v1/recovery/overview";

function statusTone(status: string): "accent" | "warning" | "neutral" {
  if (status === "ok") return "accent";
  if (status === "insufficient_data" || status === "insufficient")
    return "neutral";
  return "warning";
}

export function RecoveryDashboard() {
  const { locale, recovery: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";

  const [data, setData] = useState<RecoveryOverview | null>(
    () => peekApiCache<RecoveryOverview>(RECOVERY_OVERVIEW) ?? null
  );
  const [timeline, setTimeline] = useState<EnergyTimeline | null>(
    () =>
      peekApiCache<EnergyTimeline>("/api/v1/recovery/energy-timeline") ?? null
  );
  const [movement, setMovement] = useState<Movement | null>(
    () =>
      peekApiCache<Movement>("/api/v1/movement/overview?days=28") ?? null
  );
  const [date, setDate] = useState<string | undefined>(
    () =>
      peekApiCache<EnergyTimeline>("/api/v1/recovery/energy-timeline")?.date
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(
    () => peekApiCache(RECOVERY_OVERVIEW) === undefined
  );
  const [syncing, setSyncing] = useState(false);

  async function load(selectedDate?: string) {
    const switchingDate = Boolean(selectedDate);
    if (switchingDate || peekApiCache(RECOVERY_OVERVIEW) === undefined) {
      setLoading(true);
    }
    setError(null);
    const q = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : "";
    const timelinePath = `/api/v1/recovery/energy-timeline${q}`;

    await loadParallel(
      [
        {
          path: RECOVERY_OVERVIEW,
          apply: (overview) => {
            setData(overview as RecoveryOverview);
            setLoading(false);
          },
        },
        {
          path: timelinePath,
          apply: (energy) => {
            const typed = energy as EnergyTimeline;
            setTimeline(typed);
            setDate(typed.date);
          },
        },
        {
          path: "/api/v1/movement/overview?days=28",
          apply: (move) => setMovement(move as Movement),
        },
      ],
      {
        onError: (err) => {
          if (peekApiCache(RECOVERY_OVERVIEW) === undefined) {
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

  async function syncHealth() {
    setSyncing(true);
    try {
      await apiSend("/api/v1/sync/health", "POST");
      setTimeout(() => {
        void load(date);
        setSyncing(false);
      }, 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadError);
      setSyncing(false);
    }
  }

  const baselines = data?.baselines ?? [];
  const rhrBaseline = baselines.find((b) => b.metric === "resting_hr");
  const hrvBaseline = baselines.find((b) => b.metric === "hrv");

  const latest = data?.recent?.[0];
  const factorMap = useMemo(() => {
    const map = new Map<string, RecoveryOverview["factors"][number]>();
    data?.factors?.forEach((f) => map.set(f.metric, f));
    return map;
  }, [data?.factors]);

  const rhrSeries =
    data?.recent
      ?.map((d) => d.restingHeartRateBpm)
      .filter((v): v is number => typeof v === "number")
      .reverse() ?? [];
  const hrvSeries =
    data?.recent
      ?.map((d) => d.hrvMs)
      .filter((v): v is number => typeof v === "number")
      .reverse() ?? [];
  const bbSeries =
    data?.recent
      ?.map((d) => d.bodyBattery)
      .filter((v): v is number => typeof v === "number")
      .reverse() ?? [];

  const statusLabel =
    data?.status === "ok"
      ? t.statusOk
      : data?.status === "attention"
        ? t.statusAttention
        : data?.status === "easier_session"
          ? t.statusEasier
          : data?.status === "insufficient_data"
            ? t.statusInsufficient
            : data?.label ?? t.unavailable;

  const confidenceLabel =
    data?.status === "insufficient_data"
      ? t.statusInsufficient
      : data?.factors?.every((f) => f.status === "insufficient")
        ? t.statusInsufficient
        : data?.factors?.some((f) => f.status === "insufficient")
          ? t.factorInsufficient
          : t.statusOk;

  if (loading && !data) return <LoadingState label={t.loading} />;
  if (error && !data) return <ErrorState message={error} />;
  if (!data) return null;

  function deviationText(
    current: number | undefined,
    baseline: { value: number; unit: string } | undefined,
    higherIsWorse = false
  ) {
    if (current == null || !baseline) return t.unavailable;
    const delta = current - baseline.value;
    const sign = delta > 0 ? "+" : "";
    const tone =
      Math.abs(delta) < 0.01
        ? ""
        : higherIsWorse
          ? delta > 0
            ? " ↑"
            : " ↓"
          : delta < 0
            ? " ↓"
            : " ↑";
    return `${sign}${delta.toFixed(1)} ${baseline.unit}${tone}`;
  }

  const bbTrack = timeline?.tracks?.bodyBattery ?? [];
  const bbChart = bbTrack
    .filter((p) => !p.missing && p.v != null)
    .map((p) => ({
      label: new Date(p.t).toLocaleTimeString(dateLocale, {
        hour: "2-digit",
        minute: "2-digit",
      }),
      value: p.v as number,
    }));

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="type-display text-[var(--text)]">{t.pageTitle}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            {t.pageDescription}
          </p>
        </div>
        <Button onClick={syncHealth} disabled={syncing}>
          {syncing ? t.syncing : t.syncHealth}
        </Button>
      </header>

      {/* Status hero */}
      <Panel hero>
        <div className="flex flex-wrap items-center gap-2">
          <p className="section-label">{t.status}</p>
          <Badge tone={statusTone(data.status)}>{statusLabel}</Badge>
          {data.latestDate ? <Badge>{data.latestDate}</Badge> : null}
          <Badge tone="neutral">
            {t.confidence}: {confidenceLabel}
          </Badge>
        </div>
        <h2 className="mt-3 text-2xl font-extrabold sm:text-3xl">
          {data.label}
        </h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{data.disclaimer}</p>
        <div className="mt-4 rounded-[1rem] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-4">
          <p className="section-label">{t.recommendation}</p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text)]">
            {data.label}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {t.recommendationNote}
          </p>
        </div>
      </Panel>

      {/* Metrics with baseline context */}
      <section>
        <h2 className="mb-3 text-lg font-bold">{t.metrics}</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricPanel
            label={t.restingHr}
            factor={factorMap.get("resting_hr")}
            current={
              latest?.restingHeartRateBpm != null
                ? `${Math.round(latest.restingHeartRateBpm)} bpm`
                : t.unavailable
            }
            baseline={
              rhrBaseline
                ? `${rhrBaseline.value.toFixed(0)} bpm · n=${rhrBaseline.sampleCount}`
                : t.baselinesEmpty
            }
            deviation={deviationText(
              latest?.restingHeartRateBpm,
              rhrBaseline,
              true
            )}
            spark={rhrSeries}
            unavailable={t.unavailable}
            currentLabel={t.current}
            baselineLabel={t.personalBaseline}
            deviationLabel={t.deviation}
            okLabel={t.factorOk}
            attentionLabel={t.factorAttention}
            insufficientLabel={t.factorInsufficient}
          />
          <MetricPanel
            label={t.hrv}
            factor={factorMap.get("hrv")}
            current={
              latest?.hrvMs != null
                ? `${Math.round(latest.hrvMs)} ms`
                : t.unavailable
            }
            baseline={
              hrvBaseline
                ? `${hrvBaseline.value.toFixed(0)} ms · n=${hrvBaseline.sampleCount}`
                : t.baselinesEmpty
            }
            deviation={deviationText(latest?.hrvMs, hrvBaseline, false)}
            spark={hrvSeries}
            unavailable={t.unavailable}
            currentLabel={t.current}
            baselineLabel={t.personalBaseline}
            deviationLabel={t.deviation}
            okLabel={t.factorOk}
            attentionLabel={t.factorAttention}
            insufficientLabel={t.factorInsufficient}
          />
          <MetricPanel
            label={t.sleep}
            factor={factorMap.get("sleep")}
            current={
              latest?.sleepDurationSeconds != null
                ? formatDuration(latest.sleepDurationSeconds)
                : t.unavailable
            }
            baseline={t.baselinesEmpty}
            deviation={t.unavailable}
            spark={[]}
            note={factorMap.get("sleep")?.note}
            unavailable={t.unavailable}
            currentLabel={t.current}
            baselineLabel={t.personalBaseline}
            deviationLabel={t.deviation}
            okLabel={t.factorOk}
            attentionLabel={t.factorAttention}
            insufficientLabel={t.factorInsufficient}
          />
          <MetricPanel
            label={t.bodyBattery}
            factor={undefined}
            current={
              latest?.bodyBattery != null
                ? String(latest.bodyBattery)
                : timeline?.daily?.bodyBattery != null
                  ? String(timeline.daily.bodyBattery)
                  : t.unavailable
            }
            baseline={t.baselinesEmpty}
            deviation={t.unavailable}
            spark={bbSeries}
            unavailable={t.unavailable}
            currentLabel={t.current}
            baselineLabel={t.personalBaseline}
            deviationLabel={t.deviation}
            okLabel={t.factorOk}
            attentionLabel={t.factorAttention}
            insufficientLabel={t.factorInsufficient}
          />
        </div>
      </section>

      {/* Baseline analysis */}
      <Panel>
        <h2 className="text-lg font-bold">{t.baselineAnalysis}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">{t.baselineNote}</p>
        {!baselines.length ? (
          <div className="mt-3">
            <EmptyState title={t.baselinesEmpty} body={t.baselineNote} />
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {baselines.map((b) => (
              <li
                key={b.metric + String(b.value)}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] border border-[var(--border)] px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {b.metric.replaceAll("_", " ")}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {t.samples}: n={b.sampleCount}
                    {b.method ? ` · ${b.method}` : ""}
                  </p>
                </div>
                <span className="metric-figure whitespace-nowrap text-lg font-bold">
                  {b.value.toFixed(1)} {b.unit}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Energy timeline */}
      {timeline ? (
        <Panel hero>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold">{t.energyTimeline}</h2>
            <Badge tone="accent">{timeline.status}</Badge>
            <Badge>{timeline.timezone}</Badge>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {timeline.explanation}
          </p>
          {timeline.availableDates?.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {timeline.availableDates.slice(0, 10).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`pressable rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-semibold ${
                    d === timeline.date
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                      : "border-[var(--border)] text-[var(--muted)]"
                  }`}
                  onClick={() => void load(d)}
                >
                  {d}
                </button>
              ))}
            </div>
          ) : null}
          {!timeline.available ? (
            <div className="mt-3">
              <EmptyState title={t.timelineEmpty} body={t.timelineEmpty} />
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MetricCard
                  label={t.bodyBattery}
                  value={
                    timeline.daily?.bodyBattery != null
                      ? String(timeline.daily.bodyBattery)
                      : t.unavailable
                  }
                />
                <MetricCard
                  label={t.chargedDrained}
                  value={`${timeline.daily?.bodyBatteryCharged ?? "—"} / ${timeline.daily?.bodyBatteryDrained ?? "—"}`}
                />
                <MetricCard
                  label={t.stress}
                  value={
                    timeline.daily?.stressLevel != null
                      ? String(timeline.daily.stressLevel)
                      : t.unavailable
                  }
                />
                <MetricCard
                  label={t.bbPoints}
                  value={String(timeline.coverage?.bodyBatteryPoints ?? 0)}
                />
              </div>
              {bbChart.length >= 2 ? (
                <div className="mt-4">
                  <MetricLineChart area data={bbChart} />
                </div>
              ) : (
                <p className="mt-3 text-sm text-[var(--muted)]">
                  {t.unavailable}
                </p>
              )}
              {timeline.tracks?.sleep ? (
                <p className="mt-3 text-xs text-[var(--muted)]">
                  {t.sleep}:{" "}
                  {new Date(timeline.tracks.sleep.start).toLocaleString(
                    dateLocale
                  )}{" "}
                  →{" "}
                  {new Date(timeline.tracks.sleep.end).toLocaleString(
                    dateLocale
                  )}
                  {timeline.tracks.sleep.durationSeconds != null
                    ? ` · ${formatDuration(timeline.tracks.sleep.durationSeconds)}`
                    : ""}
                </p>
              ) : null}
            </>
          )}
        </Panel>
      ) : null}

      {/* History */}
      <Panel>
        <h2 className="text-lg font-bold">{t.history}</h2>
        {!data.recent.length ? (
          <div className="mt-3">
            <EmptyState title={t.historyEmpty} body={t.historyEmpty} />
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <p className="section-label">{t.restingHr}</p>
                <Sparkline values={rhrSeries} className="mt-2 h-10 w-full" />
              </div>
              <div>
                <p className="section-label">{t.hrv}</p>
                <Sparkline values={hrvSeries} className="mt-2 h-10 w-full" />
              </div>
              <div>
                <p className="section-label">{t.bodyBattery}</p>
                <Sparkline values={bbSeries} className="mt-2 h-10 w-full" />
              </div>
            </div>
            <ul className="mt-4 max-h-64 space-y-2 overflow-y-auto text-sm">
              {data.recent.map((d) => (
                <li
                  key={d.date}
                  className="flex flex-wrap justify-between gap-2 border-b border-[var(--border)] py-2"
                >
                  <span className="font-semibold">{d.date}</span>
                  <span className="metric-figure text-xs text-[var(--muted)] sm:text-sm">
                    RHR {d.restingHeartRateBpm ?? "—"} · HRV {d.hrvMs ?? "—"} ·
                    BB {d.bodyBattery ?? "—"} ·{" "}
                    {d.sleepDurationSeconds != null
                      ? formatDuration(d.sleepDurationSeconds)
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      {/* Movement */}
      {movement ? (
        <Panel>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold">{t.movement}</h2>
            <Badge tone="accent">{movement.status}</Badge>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {movement.explanation}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MetricCard
              label={t.avgSteps}
              value={
                movement.summary.averageSteps != null
                  ? String(movement.summary.averageSteps)
                  : t.unavailable
              }
            />
            <MetricCard
              label={t.goalDays}
              value={String(movement.summary.goalHitDays)}
            />
            <MetricCard
              label={t.floors}
              value={String(movement.summary.totalFloors)}
            />
            <MetricCard
              label={t.intensityMinutes}
              value={String(movement.summary.totalIntensityMinutes)}
            />
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

function MetricPanel({
  label,
  factor,
  current,
  baseline,
  deviation,
  spark,
  note,
  unavailable,
  currentLabel,
  baselineLabel,
  deviationLabel,
  okLabel,
  attentionLabel,
  insufficientLabel,
}: {
  label: string;
  factor?: RecoveryOverview["factors"][number];
  current: string;
  baseline: string;
  deviation: string;
  spark: number[];
  note?: string;
  unavailable: string;
  currentLabel: string;
  baselineLabel: string;
  deviationLabel: string;
  okLabel: string;
  attentionLabel: string;
  insufficientLabel: string;
}) {
  const statusLabel =
    factor?.status === "ok"
      ? okLabel
      : factor?.status === "attention"
        ? attentionLabel
        : factor?.status === "insufficient"
          ? insufficientLabel
          : undefined;

  return (
    <Panel className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <p className="section-label">{label}</p>
        {statusLabel ? (
          <Badge tone={statusTone(factor?.status ?? "")}>{statusLabel}</Badge>
        ) : null}
      </div>
      <p className="metric-figure mt-2 text-2xl font-extrabold text-[var(--accent)] sm:text-3xl">
        {current}
      </p>
      <Sparkline values={spark} className="mt-2 h-8 w-full" />
      <dl className="mt-3 space-y-1 text-xs text-[var(--muted)]">
        <div className="flex justify-between gap-2">
          <dt>{currentLabel}</dt>
          <dd className="metric-figure font-semibold text-[var(--text)]">
            {current}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>{baselineLabel}</dt>
          <dd className="text-right">{baseline}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>{deviationLabel}</dt>
          <dd className="metric-figure font-semibold text-[var(--text)]">
            {deviation}
          </dd>
        </div>
      </dl>
      {note || factor?.note ? (
        <p className="mt-2 text-xs leading-snug text-[var(--muted)]">
          {note ?? factor?.note}
        </p>
      ) : null}
      {!factor && current === unavailable ? null : null}
    </Panel>
  );
}
