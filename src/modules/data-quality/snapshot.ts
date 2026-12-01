import { getCalculationEngineVersion } from "@/modules/calculation-engine/registry";
import { getCapabilityMatrix } from "@/modules/data-quality/capabilities";
import { getDataCoverage } from "@/modules/data-quality/coverage";
import { getFeatureReadiness } from "@/modules/data-quality/readiness";
import {
  isBlockedStatus,
  syncIsStale,
  type CanonicalReadinessStatus,
} from "@/modules/data-quality/status";
import { getSyncHealth } from "@/modules/data-quality/sync-health";
import type { FeatureReadiness } from "@/modules/data-quality/types";

export const DATA_QUALITY_SNAPSHOT_VERSION = "1.0.0";

export type DataQualitySnapshot = {
  snapshotVersion: string;
  calculationEngineVersion: string;
  generatedAt: string;
  sync: {
    connectionStatus: string;
    activitiesLastSuccessfulAt: string | null;
    healthLastSuccessfulAt: string | null;
    activitiesStale: boolean;
    healthStale: boolean;
  };
  availableMetricKeys: string[];
  readiness: FeatureReadiness[];
  byFeatureId: Record<string, FeatureReadiness>;
  summary: {
    featuresReady: number;
    featuresPartial: number;
    featuresStale: number;
    featuresBlocked: number;
  };
};

function countStatus(
  readiness: FeatureReadiness[],
  status: CanonicalReadinessStatus
) {
  return readiness.filter((f) => f.status === status).length;
}

/**
 * Single quality snapshot shared by Data Quality UI, calculations, and AI context (FR-009).
 */
export async function getDataQualitySnapshot(options?: {
  now?: Date;
}): Promise<DataQualitySnapshot> {
  const now = options?.now ?? new Date();
  const [syncHealth, coverage] = await Promise.all([
    getSyncHealth(),
    getDataCoverage(),
  ]);
  const readiness = await getFeatureReadiness({
    now,
    coverage,
    syncHealth,
  });

  const availableMetricKeys = coverage.metrics
    .filter((m) => m.status === "available" || m.status === "partial")
    .map((m) => m.metricKey);

  const byFeatureId: Record<string, FeatureReadiness> = {};
  for (const feature of readiness) {
    byFeatureId[feature.featureId] = feature;
  }

  const blocked = readiness.filter((f) => isBlockedStatus(f.status));

  return {
    snapshotVersion: DATA_QUALITY_SNAPSHOT_VERSION,
    calculationEngineVersion: getCalculationEngineVersion(),
    generatedAt: now.toISOString(),
    sync: {
      connectionStatus: syncHealth.connectionStatus,
      activitiesLastSuccessfulAt: syncHealth.activities.lastSuccessfulAt,
      healthLastSuccessfulAt: syncHealth.health.lastSuccessfulAt,
      activitiesStale: syncIsStale(
        syncHealth.activities.lastSuccessfulAt,
        now
      ),
      healthStale: syncIsStale(syncHealth.health.lastSuccessfulAt, now),
    },
    availableMetricKeys,
    readiness,
    byFeatureId,
    summary: {
      featuresReady: countStatus(readiness, "ready"),
      featuresPartial: countStatus(readiness, "partial"),
      featuresStale: countStatus(readiness, "stale"),
      featuresBlocked: blocked.length,
    },
  };
}

/** Compact view safe to embed in AI context (no raw payloads). */
export function compactQualitySnapshot(snapshot: DataQualitySnapshot) {
  return {
    snapshotVersion: snapshot.snapshotVersion,
    calculationEngineVersion: snapshot.calculationEngineVersion,
    generatedAt: snapshot.generatedAt,
    sync: snapshot.sync,
    summary: snapshot.summary,
    features: snapshot.readiness.map((f) => ({
      featureId: f.featureId,
      status: f.status,
      explanation: f.explanation,
      missingMetrics: f.missingMetrics,
    })),
  };
}

export async function getDataQualityOverviewFromSnapshot() {
  const now = new Date();
  const [syncHealth, coverage, capabilities] = await Promise.all([
    getSyncHealth(),
    getDataCoverage(),
    getCapabilityMatrix(),
  ]);
  const readiness = await getFeatureReadiness({ now, coverage, syncHealth });

  const availableMetricKeys = coverage.metrics
    .filter((m) => m.status === "available" || m.status === "partial")
    .map((m) => m.metricKey);

  const byFeatureId: Record<string, FeatureReadiness> = {};
  for (const feature of readiness) {
    byFeatureId[feature.featureId] = feature;
  }

  const blockers = readiness.filter((f) => isBlockedStatus(f.status));
  const snapshot: DataQualitySnapshot = {
    snapshotVersion: DATA_QUALITY_SNAPSHOT_VERSION,
    calculationEngineVersion: getCalculationEngineVersion(),
    generatedAt: now.toISOString(),
    sync: {
      connectionStatus: syncHealth.connectionStatus,
      activitiesLastSuccessfulAt: syncHealth.activities.lastSuccessfulAt,
      healthLastSuccessfulAt: syncHealth.health.lastSuccessfulAt,
      activitiesStale: syncIsStale(
        syncHealth.activities.lastSuccessfulAt,
        now
      ),
      healthStale: syncIsStale(syncHealth.health.lastSuccessfulAt, now),
    },
    availableMetricKeys,
    readiness,
    byFeatureId,
    summary: {
      featuresReady: countStatus(readiness, "ready"),
      featuresPartial: countStatus(readiness, "partial"),
      featuresStale: countStatus(readiness, "stale"),
      featuresBlocked: blockers.length,
    },
  };

  return {
    summary: {
      connectionStatus: snapshot.sync.connectionStatus,
      activitySyncStatus: syncHealth.activities.status,
      healthSyncStatus: syncHealth.health.status,
      lastActivitySyncAt: snapshot.sync.activitiesLastSuccessfulAt,
      lastHealthSyncAt: snapshot.sync.healthLastSuccessfulAt,
      runningActivities: coverage.window.activityCount,
      dailyMetricDays: coverage.window.dailyMetricDays,
      hrSampleActivities: coverage.activityCoverage.withHrSamples,
      featuresReady: snapshot.summary.featuresReady,
      featuresLimited:
        snapshot.summary.featuresPartial + snapshot.summary.featuresStale,
      featuresPartial: snapshot.summary.featuresPartial,
      featuresStale: snapshot.summary.featuresStale,
      featuresBlocked: snapshot.summary.featuresBlocked,
    },
    syncHealth,
    coverage,
    capabilities,
    readiness: snapshot.readiness,
    topBlockers: blockers.slice(0, 5),
    qualitySnapshot: compactQualitySnapshot(snapshot),
    evaluatedAt: snapshot.generatedAt,
    calculationVersion: snapshot.calculationEngineVersion,
    snapshotVersion: snapshot.snapshotVersion,
  };
}
