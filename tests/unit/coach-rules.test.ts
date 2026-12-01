import { describe, expect, it } from "vitest";
import {
  evaluateCoachRules,
  listCoachRuleSpecs,
  resolveCoachRecommendation,
  type CoachEvalContext,
} from "@/modules/running-coach/rules-registry";
import {
  VOLUME_PROPOSAL_CAP_PERCENT,
  VOLUME_REVIEW_THRESHOLD_PERCENT,
} from "@/modules/recommendations/volume-guards";

function baseCtx(
  overrides: Partial<CoachEvalContext> = {}
): CoachEvalContext {
  return {
    recoveryStatus: "ok",
    formScore: 0,
    formHistorySufficient: true,
    zone2Percent: 50,
    zone2EligibleCount: 3,
    ranToday: false,
    daysSinceLast: 1,
    recentRunCount: 5,
    weekday: 1,
    volumeRule: {
      ruleId: "RUN-003",
      ruleVersion: "1.0.0",
      status: "not_triggered",
      explanation: "ok",
      evidence: [],
    },
    weeklyBaselineKm: 30,
    evidence: [{ metric: "recoveryStatus", value: "ok" }],
    ...overrides,
  };
}

describe("coach rule registry", () => {
  it("lists rules with unique priorities", () => {
    const specs = listCoachRuleSpecs();
    expect(specs.length).toBeGreaterThanOrEqual(8);
    const priorities = specs.map((s) => s.priority);
    expect(new Set(priorities).size).toBe(priorities.length);
  });

  it("picks recovery safety over tempo", () => {
    const evaluated = evaluateCoachRules(
      baseCtx({
        recoveryStatus: "easier_session",
        weekday: 2,
        formScore: 2,
      })
    );
    const resolved = resolveCoachRecommendation(evaluated);
    expect(resolved.primary.ruleId).toBe("COACH-REC-001");
    expect(resolved.primary.safety).toBe(true);
    expect(
      resolved.supporting.every((s) => s.ruleId !== "COACH-TEMPO-001")
    ).toBe(true);
  });

  it("falls back to default easy when nothing else fires", () => {
    const evaluated = evaluateCoachRules(baseCtx({ weekday: 1 }));
    const resolved = resolveCoachRecommendation(evaluated);
    expect(resolved.primary.ruleId).toBe("COACH-EASY-002");
  });

  it("keeps volume review and proposal caps distinct", () => {
    expect(VOLUME_REVIEW_THRESHOLD_PERCENT).toBe(20);
    expect(VOLUME_PROPOSAL_CAP_PERCENT).toBe(10);
  });
});
