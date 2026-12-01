import type {
  CanonicalReadinessStatus,
  LegacyReadinessStatus,
} from "@/modules/data-quality/status";

export type FeatureRequirementSpec = {
  featureId: string;
  label: string;
  requiredMetrics: string[];
  minimumSampleCount: number;
  sampleKey: string;
  /** Which sync domain ages this feature into stale when otherwise ready/partial. */
  syncDomain: "activities" | "health" | "either";
  /** Optional calculation metrics this feature depends on. */
  calculationMetricIds?: string[];
  explanations: Record<LegacyReadinessStatus, string>;
  canonicalExplanations?: Partial<Record<CanonicalReadinessStatus, string>>;
};

/**
 * Declarative data needs per feature (FR-007).
 * Readiness evaluation must use this registry — not ad-hoc page logic.
 */
export const FEATURE_REQUIREMENTS: FeatureRequirementSpec[] = [
  {
    featureId: "recovery",
    label: "Recovery Intelligence",
    requiredMetrics: ["daily.rhr", "daily.hrv", "daily.sleep"],
    minimumSampleCount: 7,
    sampleKey: "daily.rhr",
    syncDomain: "health",
    calculationMetricIds: ["recovery"],
    explanations: {
      ready: "Enough recovery signals for personal comparison.",
      limited: "Some recovery signals exist, but coverage is thin.",
      insufficient_data:
        "Need more RHR/HRV/sleep days before recovery status is meaningful.",
      not_supported: "Recovery metrics are not supported for this account.",
      not_synced: "Health data has not been synced into daily metrics yet.",
      error: "Recovery readiness could not be evaluated.",
    },
    canonicalExplanations: {
      stale: "Recovery signals exist, but health sync is older than 48 hours.",
    },
  },
  {
    featureId: "coach",
    label: "Smart Running Coach",
    requiredMetrics: ["activities.running"],
    minimumSampleCount: 1,
    sampleKey: "activities.running",
    syncDomain: "either",
    explanations: {
      ready: "Coach can use recent runs and available recovery signals.",
      limited: "Coach works with limited history; confidence stays lower.",
      insufficient_data: "Need at least one synced run for coach suggestions.",
      not_supported: "Coach inputs are unavailable.",
      not_synced: "No activities synced yet.",
      error: "Coach readiness could not be evaluated.",
    },
    canonicalExplanations: {
      stale: "Coach inputs exist, but sync freshness is past 48 hours.",
    },
  },
  {
    featureId: "hr_zones",
    label: "HR Zone Intelligence",
    requiredMetrics: ["activities.hr_zone_summary"],
    minimumSampleCount: 1,
    sampleKey: "activities.hr_zone_summary",
    syncDomain: "activities",
    calculationMetricIds: ["hr_zones"],
    explanations: {
      ready: "Garmin hrTimeInZone_* summaries are available.",
      limited: "Only some runs include Garmin zone-time summaries.",
      insufficient_data:
        "No Garmin zone summaries. Average/max HR alone cannot invent time-in-zone.",
      not_supported:
        "Zone summaries are not available for this account/device path.",
      not_synced: "Activities with zone summaries have not been synced.",
      error: "HR zone readiness could not be evaluated.",
    },
  },
  {
    featureId: "aerobic_efficiency",
    label: "Aerobic Efficiency",
    requiredMetrics: ["activities.hr_average", "activities.running"],
    minimumSampleCount: 3,
    sampleKey: "activities.hr_average",
    syncDomain: "activities",
    calculationMetricIds: ["aerobic_efficiency"],
    explanations: {
      ready: "Enough runs with average HR for pace-at-effort bands.",
      limited:
        "Some HR-linked runs exist, but below preferred sample threshold.",
      insufficient_data:
        "Need multiple runs ≥ 3 km with average HR before efficiency bands.",
      not_supported: "Required HR fields are not supported.",
      not_synced: "No activities with average HR synced.",
      error: "Aerobic efficiency readiness could not be evaluated.",
    },
  },
  {
    featureId: "training_load",
    label: "Advanced Training Load",
    requiredMetrics: ["activities.running", "activities.hr_zone_summary"],
    minimumSampleCount: 3,
    sampleKey: "activities.hr_zone_summary",
    syncDomain: "activities",
    calculationMetricIds: [
      "estimated_load",
      "acute_load",
      "chronic_load",
      "form",
    ],
    explanations: {
      ready: "Enough Garmin zone summaries for STRIDE Estimated Load.",
      limited:
        "Some zone summaries exist; volume still shows, but HR-load confidence is thin.",
      insufficient_data:
        "Need runs with hrTimeInZone_* before STRIDE Estimated Load (Edwards).",
      not_supported: "Training load inputs unavailable.",
      not_synced: "No activities with zone summaries synced.",
      error: "Training load readiness could not be evaluated.",
    },
  },
  {
    featureId: "aerobic_decoupling",
    label: "Aerobic Decoupling",
    requiredMetrics: ["activities.hr_samples", "activities.running"],
    minimumSampleCount: 1,
    sampleKey: "activities.hr_samples",
    syncDomain: "activities",
    calculationMetricIds: ["decoupling"],
    explanations: {
      ready: "HR+pace chart samples available for half-split decoupling.",
      limited: "Some sample coverage exists; need sustained paired HR+pace.",
      insufficient_data:
        "Need Garmin /activity/details samples before decoupling.",
      not_supported: "Sample charts unavailable for this account path.",
      not_synced: "Activity chart samples have not been enriched yet.",
      error: "Decoupling readiness could not be evaluated.",
    },
  },
  {
    featureId: "energy_timeline",
    label: "Energy & Stress Timeline",
    requiredMetrics: ["daily.body_battery", "daily.stress"],
    minimumSampleCount: 1,
    sampleKey: "daily.body_battery",
    syncDomain: "health",
    explanations: {
      ready: "Intraday/daily energy signals are populated.",
      limited: "Only one of Body Battery or stress is populated.",
      insufficient_data:
        "No Body Battery/stress series stored yet. Endpoint may succeed while user data is empty.",
      not_supported: "Intraday wellness series not supported.",
      not_synced: "Health sync has not stored wellness series.",
      error: "Energy timeline readiness could not be evaluated.",
    },
  },
  {
    featureId: "daily_movement",
    label: "Daily Movement",
    requiredMetrics: ["daily.steps"],
    minimumSampleCount: 3,
    sampleKey: "daily.steps",
    syncDomain: "health",
    explanations: {
      ready: "Enough step days for movement trends.",
      limited: "Some step days exist.",
      insufficient_data: "No step days stored from health sync.",
      not_supported: "Steps not available.",
      not_synced: "Health sync has not stored steps.",
      error: "Daily movement readiness could not be evaluated.",
    },
  },
  {
    featureId: "race_prediction",
    label: "Race Prediction",
    requiredMetrics: ["activities.running"],
    minimumSampleCount: 3,
    sampleKey: "activities.running",
    syncDomain: "activities",
    calculationMetricIds: ["race_prediction"],
    explanations: {
      ready: "Enough running history for a coverage-based race estimate.",
      limited: "Some runs exist; prediction confidence stays lower.",
      insufficient_data:
        "Need multiple comparable runs before race prediction is meaningful.",
      not_supported: "Race prediction inputs unavailable.",
      not_synced: "No activities synced yet.",
      error: "Race prediction readiness could not be evaluated.",
    },
  },
  {
    featureId: "ai_coach",
    label: "AI Coach",
    requiredMetrics: ["activities.running"],
    minimumSampleCount: 1,
    sampleKey: "activities.running",
    syncDomain: "either",
    explanations: {
      ready: "Validated STRIDE evidence is available for AI context.",
      limited:
        "AI Coach can run with limited evidence; answers stay more cautious.",
      insufficient_data:
        "Need synced runs and derived metrics before AI Coach is useful.",
      not_supported: "AI Coach inputs unavailable.",
      not_synced: "No activities synced yet for AI context.",
      error: "AI Coach readiness could not be evaluated.",
    },
    canonicalExplanations: {
      stale:
        "Evidence exists, but sync is older than 48 hours — refresh before relying on AI advice.",
    },
  },
];

export function getFeatureRequirement(
  featureId: string
): FeatureRequirementSpec | undefined {
  return FEATURE_REQUIREMENTS.find((spec) => spec.featureId === featureId);
}

export function listFeatureRequirements(): FeatureRequirementSpec[] {
  return [...FEATURE_REQUIREMENTS];
}
