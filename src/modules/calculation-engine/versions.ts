/**
 * Canonical calculation versions for STRIDE-owned metrics.
 * Bump a version when its formula or eligibility rules change.
 * Do not silently rewrite historical snapshots that stored an older version.
 */
export const CALCULATION_VERSIONS = {
  estimated_load: "1.0.0",
  acute_load: "1.0.0",
  chronic_load: "1.0.0",
  form: "1.0.0",
  hr_zones: "1.0.0",
  aerobic_efficiency: "1.0.0",
  decoupling: "1.0.0",
  recovery: "1.0.0",
  race_prediction: "1.0.0",
  running_dna: "1.0.0",
  pace_prescription: "1.0.0",
} as const;

export type CalculationMetricId = keyof typeof CALCULATION_VERSIONS;

export const CALCULATION_ENGINE_VERSION = "1.0.0";
