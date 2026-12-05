import {
  CALCULATION_VERSIONS,
  getCalculationEngineVersion,
} from "@/modules/calculation-engine";
import {
  compactQualitySnapshot,
  getDataQualitySnapshot,
} from "@/modules/data-quality/snapshot";
import {
  PROVENANCE_SNAPSHOT_VERSION,
  type MetricSnapshotEntry,
  type ProvenanceSnapshot,
} from "@/modules/provenance/types";

export async function buildProvenanceSnapshot(input: {
  period: { start: string; end: string; label?: string };
  metrics: MetricSnapshotEntry[];
  now?: Date;
  trainingDecision?: ProvenanceSnapshot["trainingDecision"];
  extraMetricVersions?: Record<string, string>;
}): Promise<ProvenanceSnapshot> {
  const quality = await getDataQualitySnapshot({ now: input.now });
  const compact = compactQualitySnapshot(quality);

  return {
    snapshotVersion: PROVENANCE_SNAPSHOT_VERSION,
    generatedAt: (input.now ?? new Date()).toISOString(),
    period: input.period,
    calculationEngineVersion: getCalculationEngineVersion(),
    metricVersions: {
      ...CALCULATION_VERSIONS,
      ...(input.extraMetricVersions ?? {}),
    },
    dataCoverage: {
      availableMetricKeys: quality.availableMetricKeys,
      featuresReady: compact.summary.featuresReady,
      featuresPartial: compact.summary.featuresPartial,
      featuresBlocked: compact.summary.featuresBlocked,
      activitiesStale: compact.sync.activitiesStale,
      healthStale: compact.sync.healthStale,
    },
    metrics: input.metrics,
    trainingDecision: input.trainingDecision ?? null,
  };
}
