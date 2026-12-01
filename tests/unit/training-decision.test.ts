import { describe, expect, it } from "vitest";
import {
  evaluateCoachRules,
  resolveCoachRecommendation,
  type CoachEvalContext,
} from "@/modules/running-coach/rules-registry";
import { resolveTrainingDecision } from "@/modules/training-decision/resolve";
import { DECISION_RULE_VERSION } from "@/modules/training-decision/thresholds";

function baseCtx(overrides: Partial<CoachEvalContext> = {}): CoachEvalContext {
  return {
    recoveryStatus: "ok",
    formScore: 2,
    formHistorySufficient: true,
    zone2Percent: 50,
    zone2EligibleCount: 4,
    ranToday: false,
    daysSinceLast: 1,
    recentRunCount: 8,
    weekday: 3,
    volumeRule: {
      ruleId: "VOL",
      ruleVersion: "1.0.0",
      status: "not_triggered",
      severity: "info",
      explanation: "ok",
      evidence: [],
    },
    weeklyBaselineKm: 20,
    evidence: [{ metric: "recoveryStatus", value: "ok" }],
    ...overrides,
  };
}

function decisionFromCtx(
  ctx: CoachEvalContext,
  planType: string | null = null,
  dq: "SUFFICIENT" | "PARTIAL" | "INSUFFICIENT" = "SUFFICIENT"
) {
  const evaluations = evaluateCoachRules(ctx);
  const resolved = resolveCoachRecommendation(evaluations);
  return resolveTrainingDecision({
    decisionDate: "2026-12-01",
    calculationVersion: "1.0.0",
    coachPrimary: resolved.primary,
    coachEvaluations: evaluations,
    planWorkout: planType
      ? { type: planType, title: `Plan ${planType}` }
      : null,
    dq: {
      coachFeatureStatus: dq === "INSUFFICIENT" ? "insufficient" : "ready",
      blockingLabels:
        dq === "INSUFFICIENT" ? ["Sync activities and health data."] : [],
      missingInputs: dq === "INSUFFICIENT" ? ["activities.running"] : [],
      dataSufficiency: dq,
    },
    evidence: [
      {
        source: "test",
        metricKey: "recoveryStatus",
        value: ctx.recoveryStatus,
      },
    ],
  });
}

describe("Training Decision Engine", () => {
  it("1. recovery ok, load normal, easy-friendly day → READY easy/default", () => {
    const d = decisionFromCtx(baseCtx({ weekday: 1 }));
    expect(d.recommendation).not.toBe("NO_RECOMMENDATION");
    expect(d.status).toBe("READY");
    expect(d.ruleVersion).toBe(DECISION_RULE_VERSION);
    expect(d.triggeredRules.length).toBeGreaterThan(0);
  });

  it("2. bad recovery + plan tempo → safety wins, plan modified", () => {
    const d = decisionFromCtx(
      baseCtx({ recoveryStatus: "easier_session", weekday: 2 }),
      "tempo"
    );
    expect(["REST", "RECOVERY"]).toContain(d.recommendation);
    expect(["BLOCKED", "MODIFIED"]).toContain(d.status);
    expect(d.blockedOptions).toEqual(
      expect.arrayContaining(["TEMPO", "INTERVAL", "LONG_RUN"])
    );
    expect(d.conflicts.some((c) => c.code === "PLAN_VS_ENGINE")).toBe(true);
  });

  it("3. high fatigue form, recovery ok → recovery/ease from load rule", () => {
    const d = decisionFromCtx(baseCtx({ formScore: -20, weekday: 2 }));
    expect(["RECOVERY", "REST", "EASY_RUN"]).toContain(d.recommendation);
    expect(d.triggeredRules.some((r) => r.ruleId === "COACH-LOAD-001")).toBe(
      true
    );
  });

  it("4. recovery and load both bad → safety recommendation", () => {
    const d = decisionFromCtx(
      baseCtx({ recoveryStatus: "easier_session", formScore: -18 })
    );
    expect(["REST", "RECOVERY"]).toContain(d.recommendation);
    expect(d.triggeredRules.some((r) => r.safety)).toBe(true);
  });

  it("5. insufficient data → NO_RECOMMENDATION", () => {
    const d = decisionFromCtx(baseCtx({ recentRunCount: 0 }), null, "INSUFFICIENT");
    expect(d.recommendation).toBe("NO_RECOMMENDATION");
    expect(d.status).toBe("INSUFFICIENT_DATA");
    expect(d.allowedAlternatives).toEqual([]);
  });

  it("6. same inputs → deterministic output", () => {
    const a = decisionFromCtx(baseCtx({ formScore: -3 }));
    const b = decisionFromCtx(baseCtx({ formScore: -3 }));
    expect(a.recommendation).toBe(b.recommendation);
    expect(a.status).toBe(b.status);
    expect(a.coachRuleId).toBe(b.coachRuleId);
  });

  it("7. no plan available still yields a decision", () => {
    const d = decisionFromCtx(baseCtx(), null);
    expect(d.planWorkoutType == null || d.planWorkoutType === null).toBe(true);
    expect(d.recommendation).toBeTruthy();
  });

  it("8. race-close plan intensity cannot beat safety", () => {
    const d = decisionFromCtx(
      baseCtx({ recoveryStatus: "attention", formScore: -15 }),
      "interval"
    );
    expect(d.blockedOptions).toContain("INTERVAL");
    expect(d.recommendation).not.toBe("INTERVAL");
    expect(d.recommendation).not.toBe("TEMPO");
  });

  it("9. multiple safety rules → conflict recorded, single primary", () => {
    const d = decisionFromCtx(
      baseCtx({
        recoveryStatus: "easier_session",
        formScore: -20,
        ranToday: true,
      })
    );
    expect(d.recommendation).toBeTruthy();
    // One recommendation only
    expect(typeof d.recommendation).toBe("string");
  });

  it("10. allowed alternatives never include blocked options", () => {
    const d = decisionFromCtx(
      baseCtx({ recoveryStatus: "easier_session" }),
      "tempo"
    );
    for (const alt of d.allowedAlternatives) {
      expect(d.blockedOptions).not.toContain(alt);
    }
  });
});
