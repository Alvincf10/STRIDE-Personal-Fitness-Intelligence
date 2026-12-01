/**
 * Versioned decision thresholds (documented, testable — not medical cutoffs).
 * Aligns with Deterministic Coach rules in running-coach/rules-registry.
 */
export const DECISION_RULE_VERSION = "1.0.0";

export const DECISION_THRESHOLDS = {
  /** COACH-LOAD-001: form below this → ease / recovery. */
  formFatigue: -12,
  /** COACH-TEMPO-001: form must be at/above this for optional tempo. */
  formTempoMin: -8,
  /** Zone 2 share (%) below this → prefer easy aerobic. */
  zone2MinSharePercent: 35,
  /** Days since last run before "ease back in". */
  returnFromBreakDays: 3,
} as const;

export const DECISION_THRESHOLD_NOTES = [
  `Form fatigue trigger: formScore < ${DECISION_THRESHOLDS.formFatigue} (Banister CTL−ATL).`,
  `Tempo allowed only when formScore >= ${DECISION_THRESHOLDS.formTempoMin} or form unavailable.`,
  `Zone 2 rebuild when share < ${DECISION_THRESHOLDS.zone2MinSharePercent}% with eligible zone summaries.`,
] as const;
