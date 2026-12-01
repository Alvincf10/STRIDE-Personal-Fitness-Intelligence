import type {
  CanonicalReadinessStatus,
  LegacyReadinessStatus,
} from "@/modules/data-quality/status";

export type AvailabilityStatus =
  | "available"
  | "limited"
  | "insufficient_data"
  | "not_supported"
  | "not_synced"
  | "empty"
  | "error"
  | "partial";

/** @deprecated Prefer CanonicalReadinessStatus via FeatureReadiness.status */
export type FeatureReadinessStatus = LegacyReadinessStatus;

export type FeatureReadiness = {
  featureId: string;
  label: string;
  /** Canonical PRD status (FR-006). */
  status: CanonicalReadinessStatus;
  /** Internal computation status before stale mapping. */
  legacyStatus: LegacyReadinessStatus;
  requiredMetrics: string[];
  availableMetrics: string[];
  missingMetrics: string[];
  sampleCount: number;
  minimumSampleCount: number;
  coverage: number | null;
  evaluatedAt: string;
  explanation: string;
  nextAction: string | null;
  syncDomain: "activities" | "health" | "either";
  calculationMetricIds: string[];
};

export type MetricAvailability = {
  metricKey: string;
  label: string;
  status: AvailabilityStatus;
  recordCount: number;
  lastObservedAt: string | null;
  sourceEndpoint: string;
  explanation: string;
};
