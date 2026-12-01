import { actionForReadiness } from "@/modules/data-quality/actions";
import { FEATURE_REQUIREMENTS } from "@/modules/data-quality/registry";
import { getDataCoverage } from "@/modules/data-quality/coverage";
import {
  syncIsStale,
  toCanonicalReadinessStatus,
  type LegacyReadinessStatus,
} from "@/modules/data-quality/status";
import type { FeatureReadiness } from "@/modules/data-quality/types";
import { getSyncHealth } from "@/modules/data-quality/sync-health";

export function legacyStatusFrom(
  available: string[],
  required: string[],
  sampleCount: number,
  minimumSampleCount: number
): LegacyReadinessStatus {
  const missing = required.filter((m) => !available.includes(m));
  if (missing.length === required.length) {
    return sampleCount === 0 ? "not_synced" : "insufficient_data";
  }
  if (missing.length > 0 || sampleCount < minimumSampleCount) {
    return sampleCount === 0 ? "insufficient_data" : "limited";
  }
  return "ready";
}

function explanationFor(
  legacy: LegacyReadinessStatus,
  canonical: ReturnType<typeof toCanonicalReadinessStatus>,
  spec: (typeof FEATURE_REQUIREMENTS)[number]
): string {
  if (canonical === "stale") {
    return (
      spec.canonicalExplanations?.stale ??
      `${spec.label} data exists, but sync is older than 48 hours.`
    );
  }
  return (
    spec.canonicalExplanations?.[canonical] ?? spec.explanations[legacy]
  );
}

function domainIsStale(
  syncDomain: "activities" | "health" | "either",
  sync: Awaited<ReturnType<typeof getSyncHealth>>,
  now: Date
): boolean {
  const activitiesStale = syncIsStale(sync.activities.lastSuccessfulAt, now);
  const healthStale = syncIsStale(sync.health.lastSuccessfulAt, now);
  if (syncDomain === "activities") return activitiesStale;
  if (syncDomain === "health") return healthStale;
  // Coach / AI: activity freshness is the primary signal.
  return activitiesStale;
}

export async function getFeatureReadiness(options?: {
  now?: Date;
  coverage?: Awaited<ReturnType<typeof getDataCoverage>>;
  syncHealth?: Awaited<ReturnType<typeof getSyncHealth>>;
}): Promise<FeatureReadiness[]> {
  const now = options?.now ?? new Date();
  const [coverage, syncHealth] = await Promise.all([
    options?.coverage
      ? Promise.resolve(options.coverage)
      : getDataCoverage(),
    options?.syncHealth
      ? Promise.resolve(options.syncHealth)
      : getSyncHealth(),
  ]);

  const available = coverage.metrics
    .filter((m) => m.status === "available" || m.status === "partial")
    .map((m) => m.metricKey);
  const count = (key: string) =>
    coverage.metrics.find((m) => m.metricKey === key)?.recordCount ?? 0;
  const evaluatedAt = now.toISOString();

  return FEATURE_REQUIREMENTS.map((spec) => {
    const sampleCount = count(spec.sampleKey);
    const availableMetrics = spec.requiredMetrics.filter((m) =>
      available.includes(m)
    );
    const missingMetrics = spec.requiredMetrics.filter(
      (m) => !available.includes(m)
    );
    const legacyStatus = legacyStatusFrom(
      available,
      spec.requiredMetrics,
      sampleCount,
      spec.minimumSampleCount
    );
    const stale = domainIsStale(spec.syncDomain, syncHealth, now);
    const status = toCanonicalReadinessStatus(legacyStatus, { stale });
    const coverageRatio =
      spec.requiredMetrics.length === 0
        ? null
        : Number(
            (availableMetrics.length / spec.requiredMetrics.length).toFixed(2)
          );

    const explanation = explanationFor(legacyStatus, status, spec);
    return {
      featureId: spec.featureId,
      label: spec.label,
      status,
      legacyStatus,
      requiredMetrics: spec.requiredMetrics,
      availableMetrics,
      missingMetrics,
      sampleCount,
      minimumSampleCount: spec.minimumSampleCount,
      coverage: coverageRatio,
      evaluatedAt,
      explanation,
      nextAction: actionForReadiness({
        featureId: spec.featureId,
        status,
        missingMetrics,
      }),
      syncDomain: spec.syncDomain,
      calculationMetricIds: spec.calculationMetricIds ?? [],
    };
  });
}
