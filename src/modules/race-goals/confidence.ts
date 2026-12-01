/**
 * Documented, testable race-prediction confidence criteria (FR-031).
 * Thresholds live here so UI, Coach, and AI share one table.
 */

export type FactorStatus = "ok" | "weak" | "missing";

export type ConfidenceLevel = "high" | "medium" | "low" | "insufficient";

export const RACE_CONFIDENCE_CRITERIA = {
  minCoverageForEstimate: 0.5,
  highCoverage: 0.9,
  mediumCoverage: 0.75,
  minComparableRunsWeak: 1,
  minComparableRunsOk: 3,
  volume28dOkKm: 20,
  volume28dWeakKm: 8,
  runDays28Ok: 8,
  runDays28Weak: 3,
  formOk: -8,
  formWeak: -15,
  decouplingOkPercent: 5,
  decouplingWeakPercent: 10,
  fatigueFormThreshold: -12,
  fatigueDecouplingPercent: 8,
  rangePad: {
    high: 0.04,
    medium: 0.06,
    low: 0.1,
    insufficient: 0.1,
  },
  fatigueFormPad: 0.03,
  fatigueDecouplingPad: 0.02,
  maxMissingForEstimate: 3,
  highOkCount: 4,
  mediumOkCount: 3,
} as const;

export function coverageFactorStatus(
  coverage: number,
  hasTarget: boolean
): FactorStatus {
  if (!hasTarget) return "missing";
  if (coverage >= RACE_CONFIDENCE_CRITERIA.highCoverage) return "ok";
  if (coverage >= RACE_CONFIDENCE_CRITERIA.minCoverageForEstimate) return "weak";
  return "missing";
}

export function comparableRunsFactorStatus(count: number): FactorStatus {
  if (count >= RACE_CONFIDENCE_CRITERIA.minComparableRunsOk) return "ok";
  if (count >= RACE_CONFIDENCE_CRITERIA.minComparableRunsWeak) return "weak";
  return "missing";
}

export function volumeFactorStatus(volume28dKm: number): FactorStatus {
  if (volume28dKm >= RACE_CONFIDENCE_CRITERIA.volume28dOkKm) return "ok";
  if (volume28dKm >= RACE_CONFIDENCE_CRITERIA.volume28dWeakKm) return "weak";
  return "missing";
}

export function consistencyFactorStatus(runDays28: number): FactorStatus {
  if (runDays28 >= RACE_CONFIDENCE_CRITERIA.runDays28Ok) return "ok";
  if (runDays28 >= RACE_CONFIDENCE_CRITERIA.runDays28Weak) return "weak";
  return "missing";
}

export function formFactorStatus(formScore: number | null): FactorStatus {
  if (formScore == null) return "missing";
  if (formScore >= RACE_CONFIDENCE_CRITERIA.formOk) return "ok";
  if (formScore >= RACE_CONFIDENCE_CRITERIA.formWeak) return "weak";
  return "missing";
}

export function decouplingFactorStatus(
  decouplingPercent: number | null | undefined
): FactorStatus {
  if (decouplingPercent == null) return "missing";
  if (decouplingPercent <= RACE_CONFIDENCE_CRITERIA.decouplingOkPercent) {
    return "ok";
  }
  if (decouplingPercent <= RACE_CONFIDENCE_CRITERIA.decouplingWeakPercent) {
    return "weak";
  }
  return "missing";
}

export function resolveRaceConfidence(input: {
  evidenceEnough: boolean;
  okCount: number;
  missingCount: number;
  coverage: number;
}): ConfidenceLevel {
  const c = RACE_CONFIDENCE_CRITERIA;
  if (
    !input.evidenceEnough ||
    input.missingCount > c.maxMissingForEstimate
  ) {
    return "insufficient";
  }
  if (input.okCount >= c.highOkCount && input.coverage >= c.highCoverage) {
    return "high";
  }
  if (input.okCount >= c.mediumOkCount || input.coverage >= c.mediumCoverage) {
    return "medium";
  }
  return "low";
}

export function rangePadForConfidence(
  confidence: ConfidenceLevel,
  formScore: number | null,
  decouplingPercent: number | null | undefined
): number {
  const c = RACE_CONFIDENCE_CRITERIA;
  const base = c.rangePad[confidence];
  const fatiguePad =
    (formScore != null && formScore < c.fatigueFormThreshold
      ? c.fatigueFormPad
      : 0) +
    (decouplingPercent != null &&
    decouplingPercent > c.fatigueDecouplingPercent
      ? c.fatigueDecouplingPad
      : 0);
  return base + fatiguePad;
}
