/**
 * Shared provenance envelope for historical reviews/reports (FR-059–065).
 * Snapshots freeze the metrics used at generation time so later syncs
 * do not silently rewrite past narratives.
 */

export type MetricSnapshotEntry = {
  metricId: string;
  value: number | string | null;
  unit?: string;
  calculationVersion: string;
  dataSufficiency?: string;
};

export type DecisionProvenanceRef = {
  recommendation: string;
  status: string;
  ruleVersion: string;
  calculationVersion: string;
  decisionDate: string;
  generatedAt: string;
};

export type ProvenanceSnapshot = {
  snapshotVersion: string;
  generatedAt: string;
  period: { start: string; end: string; label?: string };
  calculationEngineVersion: string;
  metricVersions: Record<string, string>;
  dataCoverage: {
    availableMetricKeys: string[];
    featuresReady: number;
    featuresPartial: number;
    featuresBlocked: number;
    activitiesStale: boolean;
    healthStale: boolean;
  };
  metrics: MetricSnapshotEntry[];
  /** Frozen Training Decision used when the report was built (FR-IR-013). */
  trainingDecision?: DecisionProvenanceRef | null;
};

export const PROVENANCE_SNAPSHOT_VERSION = "1.0.0";
