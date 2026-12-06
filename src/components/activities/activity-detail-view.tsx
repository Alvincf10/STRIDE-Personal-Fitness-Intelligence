"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, MapPin } from "lucide-react";
import {
  ElevationSeriesChart,
  HrSeriesChart,
  PaceSeriesChart,
  summarizeSamples,
} from "@/components/activities/charts/sample-series-chart";
import { RouteMap } from "@/components/activities/route-map";
import {
  extractActivityLocation,
  type ActivityDetailResponse,
} from "@/components/activities/types";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  IntensityBadge,
  LoadingState,
  MetricCard,
  Panel,
} from "@/components/shared/ui";
import { apiGet, apiSend } from "@/lib/client/api";
import {
  fillActivitiesTemplate,
  useLocale,
} from "@/lib/i18n";
import {
  formatDistance,
  formatDuration,
  formatPace,
} from "@/lib/utils/units";

export function ActivityDetailView({ activityId }: { activityId: string }) {
  const { locale, activities: t } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : "id-ID";
  const [data, setData] = useState<ActivityDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fitBusy, setFitBusy] = useState(false);
  const [fitNote, setFitNote] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await apiGet<ActivityDetailResponse>(
          `/api/v1/activities/${activityId}`
        );
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t.detailError);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [activityId, t.detailError]);

  const a = data?.activity;
  const evaluation = data?.evaluation;
  const samples = data?.detail?.samples;
  const series = useMemo(() => summarizeSamples(samples), [samples]);
  const location = extractActivityLocation(a?.rawPayload ?? null);

  async function downloadFit() {
    setFitBusy(true);
    setFitNote(null);
    try {
      const artifact = await apiSend<{
        status?: string;
        byteSize?: number;
        checksumSha256?: string;
        sanitizedError?: string;
        parse?: {
          recordCount?: number;
          routePoints?: number;
          lapCount?: number;
          status?: string;
        };
      }>("/api/v1/fit/download", "POST", { activityId });
      const parseBit = artifact.parse
        ? ` · ${artifact.parse.recordCount ?? 0} / ${artifact.parse.routePoints ?? 0}`
        : "";
      setFitNote(
        artifact.sanitizedError
          ? artifact.sanitizedError
          : `FIT ${artifact.status ?? "ok"}${
              artifact.byteSize != null ? ` · ${artifact.byteSize} B` : ""
            }${
              artifact.checksumSha256
                ? ` · ${artifact.checksumSha256.slice(0, 12)}…`
                : ""
            }${parseBit}`
      );
      const refreshed = await apiGet<ActivityDetailResponse>(
        `/api/v1/activities/${activityId}`
      );
      setData(refreshed);
    } catch (err) {
      setFitNote(err instanceof Error ? err.message : t.detailError);
    } finally {
      setFitBusy(false);
    }
  }

  if (loading && !data) {
    return <LoadingState label={t.loadingDetail} />;
  }
  if (error && !data) {
    return (
      <div className="space-y-4">
        <BackLink label={t.backToList} />
        <ErrorState message={error} />
      </div>
    );
  }
  if (!a) return null;

  const started = new Date(a.startedAt);
  const laps = data?.detail?.laps ?? [];

  return (
    <div className="space-y-5">
      <BackLink label={t.backToList} />

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="section-label mb-2">{t.detailEyebrow}</p>
          <h1 className="type-display text-[var(--text)]">
            {a.activityName || t.typeRunning}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {started.toLocaleString(dateLocale, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              {location ?? t.locationUnavailable}
            </span>
            <span aria-hidden>·</span>
            <span>
              {t.activityTypeLabel}: {a.activityType || t.typeRunning}
            </span>
            {evaluation?.sourceLabel ? (
              <>
                <span aria-hidden>·</span>
                <span>{evaluation.sourceLabel}</span>
              </>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <IntensityBadge averageHeartRateBpm={a.averageHeartRateBpm} />
          <Button
            variant="ghost"
            onClick={downloadFit}
            disabled={fitBusy}
          >
            {fitBusy ? t.downloadingFit : t.downloadFit}
          </Button>
        </div>
      </header>

      {fitNote ? (
        <p className="text-xs text-[var(--muted)]">FIT: {fitNote}</p>
      ) : null}

      <section>
        <h2 className="mb-3 text-lg font-bold">{t.performanceSummary}</h2>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <MetricCard
            label={t.distance}
            value={formatDistance(a.distanceMeters, "km")}
            size="lg"
          />
          <MetricCard
            label={t.duration}
            value={formatDuration(a.durationSeconds)}
          />
          <MetricCard
            label={t.pace}
            value={formatPace(a.averagePaceSecPerKm, "min/km")}
          />
          <MetricCard
            label={t.avgHr}
            value={
              a.averageHeartRateBpm != null
                ? `${Math.round(a.averageHeartRateBpm)} ${t.bpm}`
                : t.unavailable
            }
          />
          <MetricCard
            label={t.elevationGain}
            value={
              a.elevationGainMeters != null
                ? `${Math.round(a.elevationGainMeters)} ${t.meters}`
                : t.unavailable
            }
          />
          <MetricCard
            label={t.cadence}
            value={
              a.averageCadenceSpm != null
                ? `${Math.round(a.averageCadenceSpm)} ${t.spm}`
                : t.unavailable
            }
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MetricCard
            label={t.maxHr}
            value={
              a.maxHeartRateBpm != null
                ? `${Math.round(a.maxHeartRateBpm)} ${t.bpm}`
                : t.unavailable
            }
          />
          <MetricCard
            label={t.bestPace}
            value={formatPace(a.bestPaceSecPerKm, "min/km")}
          />
          <MetricCard
            label={t.calories}
            value={
              a.calories != null
                ? String(Math.round(a.calories))
                : t.unavailable
            }
          />
          <MetricCard label={t.elevationLoss} value={t.unavailable} />
        </div>
      </section>

      <Panel hero>
        <h2 className="text-lg font-bold">{t.route}</h2>
        <div className="mt-3">
          {(data?.detail?.routePoints?.length ?? 0) > 0 ? (
            <RouteMap
              points={data?.detail?.routePoints ?? []}
              source={data?.detail?.routeSource}
            />
          ) : (
            <p className="text-sm text-[var(--muted)]">{t.routeUnavailable}</p>
          )}
        </div>
      </Panel>

      <Panel>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">{t.paceAnalysis}</h2>
          {series?.hasPace ? (
            <Badge tone="accent">
              {fillActivitiesTemplate(t.sampleCount, { count: series.count })}
            </Badge>
          ) : null}
        </div>
        {!series?.hasPace ? (
          <div className="mt-3">
            <EmptyState
              title={t.noSamples}
              body={evaluation?.sampleStatus.explanation ?? t.samplesHint}
            />
          </div>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <MetricCard
                label={t.pace}
                value={formatPace(a.averagePaceSecPerKm, "min/km")}
              />
              <MetricCard
                label={t.bestSamplePace}
                value={formatPace(series.paceBest ?? undefined, "min/km")}
              />
              <MetricCard
                label={t.medianSamplePace}
                value={formatPace(series.paceMedian ?? undefined, "min/km")}
              />
            </div>
            <div className="mt-4">
              <PaceSeriesChart samples={samples!} />
            </div>
          </>
        )}
      </Panel>

      <Panel>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold">{t.hrAnalysis}</h2>
          {series?.hasHr ? (
            <Badge tone="accent">
              {fillActivitiesTemplate(t.sampleCount, { count: series.count })}
            </Badge>
          ) : null}
        </div>
        {!series?.hasHr ? (
          <div className="mt-3">
            <EmptyState
              title={t.noSamples}
              body={evaluation?.sampleStatus.explanation ?? t.samplesHint}
            />
          </div>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <MetricCard
                label={t.avgHr}
                value={
                  a.averageHeartRateBpm != null
                    ? `${Math.round(a.averageHeartRateBpm)} ${t.bpm}`
                    : t.unavailable
                }
              />
              <MetricCard
                label={t.maxHr}
                value={
                  a.maxHeartRateBpm != null
                    ? `${Math.round(a.maxHeartRateBpm)} ${t.bpm}`
                    : t.unavailable
                }
              />
              <MetricCard
                label={t.hrRange}
                value={
                  series.hrMin != null && series.hrMax != null
                    ? `${series.hrMin}–${series.hrMax}`
                    : t.unavailable
                }
              />
            </div>
            <div className="mt-4">
              <HrSeriesChart samples={samples!} />
            </div>
          </>
        )}

        {evaluation?.zones ? (
          <div className="mt-5">
            <h3 className="text-sm font-bold">{t.hrZones}</h3>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {(["z1", "z2", "z3", "z4", "z5"] as const).map((key) => (
                <div
                  key={key}
                  className="min-w-0 rounded-[1rem] border border-[var(--border)] bg-[var(--surface)]/50 p-2 sm:p-3"
                >
                  <p className="section-label">{key.toUpperCase()}</p>
                  <p className="metric-figure mt-1 text-lg font-extrabold text-[var(--accent)] sm:text-2xl">
                    {evaluation.zones!.percents[key]}%
                  </p>
                  <p className="mt-1 truncate text-[10px] text-[var(--muted)] sm:text-xs">
                    {formatDuration(evaluation.zones!.seconds[key])}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Panel>

      <Panel>
        <h2 className="text-lg font-bold">{t.elevationAnalysis}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <MetricCard
            label={t.elevationGain}
            value={
              a.elevationGainMeters != null
                ? `${Math.round(a.elevationGainMeters)} ${t.meters}`
                : t.unavailable
            }
          />
          <MetricCard label={t.elevationLoss} value={t.unavailable} />
          <MetricCard
            label={t.elevationRange}
            value={
              series?.elevMin != null && series.elevMax != null
                ? `${Math.round(series.elevMin)}–${Math.round(series.elevMax)} ${t.meters}`
                : t.unavailable
            }
          />
        </div>
        {series?.hasElev ? (
          <div className="mt-4">
            <ElevationSeriesChart samples={samples!} />
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--muted)]">{t.unavailable}</p>
        )}
      </Panel>

      <Panel>
        <h2 className="text-lg font-bold">{t.lapAnalysis}</h2>
        {!laps.length ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t.noLaps}</p>
        ) : (
          <>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[10px] uppercase tracking-wide text-[var(--muted)]">
                    <th className="px-2 py-2 font-semibold">{t.lap}</th>
                    <th className="px-2 py-2 font-semibold">{t.distance}</th>
                    <th className="px-2 py-2 font-semibold">{t.duration}</th>
                    <th className="px-2 py-2 font-semibold">{t.pace}</th>
                    <th className="px-2 py-2 font-semibold">{t.avgHr}</th>
                    <th className="px-2 py-2 font-semibold">{t.elevation}</th>
                  </tr>
                </thead>
                <tbody>
                  {laps.map((lap) => (
                    <tr
                      key={lap.lapNumber}
                      className="border-b border-[var(--border)]/60"
                    >
                      <td className="px-2 py-3 font-semibold">
                        {lap.splitType
                          ? lap.splitType.replaceAll("_", " ")
                          : `${t.lap} ${lap.lapNumber}`}
                      </td>
                      <td className="metric-figure px-2 py-3">
                        {formatDistance(lap.distanceMeters, "km")}
                      </td>
                      <td className="metric-figure px-2 py-3">
                        {formatDuration(lap.durationSeconds)}
                      </td>
                      <td className="metric-figure px-2 py-3">
                        {formatPace(lap.averagePaceSecPerKm, "min/km")}
                      </td>
                      <td className="metric-figure px-2 py-3">
                        {lap.averageHeartRateBpm != null
                          ? `${Math.round(lap.averageHeartRateBpm)}`
                          : t.unavailable}
                      </td>
                      <td className="metric-figure px-2 py-3">
                        {t.unavailable}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-4 space-y-2 md:hidden">
              {laps.map((lap) => (
                <li
                  key={lap.lapNumber}
                  className="rounded-[1rem] border border-[var(--border)] bg-[var(--surface-raised)]/40 px-4 py-3"
                >
                  <p className="font-semibold">
                    {lap.splitType
                      ? lap.splitType.replaceAll("_", " ")
                      : `${t.lap} ${lap.lapNumber}`}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <LapMetric
                      label={t.distance}
                      value={formatDistance(lap.distanceMeters, "km")}
                    />
                    <LapMetric
                      label={t.duration}
                      value={formatDuration(lap.durationSeconds)}
                    />
                    <LapMetric
                      label={t.pace}
                      value={formatPace(lap.averagePaceSecPerKm, "min/km")}
                    />
                    <LapMetric
                      label={t.avgHr}
                      value={
                        lap.averageHeartRateBpm != null
                          ? `${Math.round(lap.averageHeartRateBpm)} ${t.bpm}`
                          : t.unavailable
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Panel>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 text-left"
          onClick={() => setAdvancedOpen((v) => !v)}
          aria-expanded={advancedOpen}
        >
          <h2 className="text-lg font-bold">
            {advancedOpen ? t.hideAdvanced : t.advancedMetrics}
          </h2>
          <ChevronDown
            className={`h-5 w-5 transition ${advancedOpen ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        {advancedOpen ? (
          <div className="mt-4 space-y-5">
            {evaluation?.garminTrainingEffect ? (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold">{t.trainingEffect}</h3>
                  {evaluation.garminTrainingEffect.trainingEffectLabel ? (
                    <Badge tone="accent">
                      {evaluation.garminTrainingEffect.trainingEffectLabel}
                    </Badge>
                  ) : null}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <MetricCard
                    label={t.teAerobic}
                    value={
                      evaluation.garminTrainingEffect.aerobicTrainingEffect !=
                      null
                        ? String(
                            evaluation.garminTrainingEffect
                              .aerobicTrainingEffect
                          )
                        : t.unavailable
                    }
                  />
                  <MetricCard
                    label={t.teAnaerobic}
                    value={
                      evaluation.garminTrainingEffect
                        .anaerobicTrainingEffect != null
                        ? String(
                            evaluation.garminTrainingEffect
                              .anaerobicTrainingEffect
                          )
                        : t.unavailable
                    }
                  />
                  <MetricCard
                    label={t.garminLoad}
                    value={
                      evaluation.garminTrainingEffect.garminTrainingLoad !=
                      null
                        ? String(
                            evaluation.garminTrainingEffect.garminTrainingLoad
                          )
                        : t.unavailable
                    }
                  />
                </div>
              </div>
            ) : null}

            {evaluation?.dynamics ? (
              <div>
                <h3 className="font-bold">{t.dynamics}</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <MetricCard
                    label={t.strideLength}
                    value={
                      evaluation.dynamics.avgStrideLengthCm != null
                        ? `${evaluation.dynamics.avgStrideLengthCm.toFixed(0)} cm`
                        : t.unavailable
                    }
                  />
                  <MetricCard
                    label={t.groundContact}
                    value={
                      evaluation.dynamics.avgGroundContactTimeMs != null
                        ? `${Math.round(evaluation.dynamics.avgGroundContactTimeMs)} ms`
                        : t.unavailable
                    }
                  />
                  <MetricCard
                    label={t.avgPower}
                    value={
                      evaluation.dynamics.avgPowerWatts != null
                        ? `${Math.round(evaluation.dynamics.avgPowerWatts)} W`
                        : t.unavailable
                    }
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

function BackLink({ label }: { label: string }) {
  return (
    <Link
      href="/activities"
      className="inline-flex min-h-[var(--touch-min)] items-center gap-2 text-sm font-semibold text-[var(--accent)]"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      {label}
    </Link>
  );
}

function LapMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="section-label">{label}</p>
      <p className="metric-figure mt-0.5 truncate font-semibold">{value}</p>
    </div>
  );
}
