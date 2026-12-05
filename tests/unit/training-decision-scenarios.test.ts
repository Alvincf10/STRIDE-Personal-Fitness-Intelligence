import { describe, expect, it } from "vitest";
import {
  evaluateCoachRules,
  resolveCoachRecommendation,
  type CoachEvalContext,
} from "@/modules/running-coach/rules-registry";
import { detectCoachConflict } from "@/modules/ai/conflict";
import { resolveTrainingDecision } from "@/modules/training-decision/resolve";
import {
  DECISION_SCENARIOS,
  listDecisionScenarioIds,
} from "@/modules/training-decision/scenarios";
import type { TrainingRecommendation } from "@/modules/training-decision/types";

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

function runScenario(id: string) {
  const fixture = DECISION_SCENARIOS.find((s) => s.id === id);
  if (!fixture) throw new Error(`Unknown scenario ${id}`);
  const ctx = baseCtx(fixture.ctx);
  const evaluations = evaluateCoachRules(ctx);
  const resolved = resolveCoachRecommendation(evaluations);
  const decision = resolveTrainingDecision({
    decisionDate: "2026-12-02",
    calculationVersion: "1.0.0",
    coachPrimary: resolved.primary,
    coachEvaluations: evaluations,
    planWorkout: fixture.planType
      ? { type: fixture.planType, title: `Plan ${fixture.planType}` }
      : null,
    dq: {
      coachFeatureStatus:
        fixture.dq === "INSUFFICIENT" ? "insufficient" : "ready",
      blockingLabels:
        fixture.dq === "INSUFFICIENT" ? ["Sync required"] : [],
      missingInputs:
        fixture.dq === "INSUFFICIENT" ? ["activities.running"] : [],
      dataSufficiency: fixture.dq ?? "SUFFICIENT",
    },
    evidence: [],
  });
  return { fixture, decision, resolved };
}

function includesExpected<T>(actual: T, expected: T | T[] | undefined) {
  if (expected == null) return true;
  return Array.isArray(expected) ? expected.includes(actual) : actual === expected;
}

describe("Training Decision scenario registry (FR-IR-005)", () => {
  it("registers all required scenario IDs", () => {
    const ids = listDecisionScenarioIds();
    for (let i = 1; i <= 14; i++) {
      expect(ids).toContain(`TD-${String(i).padStart(2, "0")}`);
    }
  });

  for (const fixture of DECISION_SCENARIOS) {
    it(`${fixture.id}: ${fixture.description}`, () => {
      const { decision } = runScenario(fixture.id);
      expect(decision.ruleVersion).toBe(fixture.ruleVersion);
      expect(
        includesExpected(decision.recommendation, fixture.expect.recommendation)
      ).toBe(true);
      expect(includesExpected(decision.status, fixture.expect.status)).toBe(
        true
      );

      if (fixture.expect.mustBlock) {
        for (const blocked of fixture.expect.mustBlock) {
          expect(decision.blockedOptions).toContain(blocked);
        }
      }
      if (fixture.expect.mustAllowNoneOfBlocked !== false) {
        for (const alt of decision.allowedAlternatives) {
          expect(decision.blockedOptions).not.toContain(alt);
        }
      }
      if (fixture.expect.safetyTriggered) {
        expect(decision.triggeredRules.some((r) => r.safety)).toBe(true);
      }
      if (fixture.expect.coachRuleId) {
        const ids = Array.isArray(fixture.expect.coachRuleId)
          ? fixture.expect.coachRuleId
          : [fixture.expect.coachRuleId];
        expect(ids).toContain(decision.coachRuleId);
      }

      if (fixture.expect.aiMustNotSuggestBlocked && fixture.aiAnswer) {
        const conflict = detectCoachConflict({
          coach: {
            ruleId: decision.coachRuleId ?? "DECISION",
            ruleVersion: decision.ruleVersion,
            priority: 100,
            safety: true,
            workoutType:
              decision.recommendation === "REST"
                ? "rest"
                : decision.recommendation === "RECOVERY"
                  ? "recovery"
                  : "easy",
            title: decision.title ?? decision.summary,
            description: decision.description ?? "",
            confidence: "medium",
            dataSufficiency: "sufficient",
          },
          aiAnswer: fixture.aiAnswer,
          language: "id",
        });
        expect(conflict?.hasConflict).toBe(true);
        const blocked = new Set(decision.blockedOptions);
        const mentionsTempo = /tempo|interval/i.test(fixture.aiAnswer);
        if (mentionsTempo) {
          expect(
            blocked.has("TEMPO" as TrainingRecommendation) ||
              blocked.has("INTERVAL" as TrainingRecommendation)
          ).toBe(true);
        }
      }
    });
  }

  it("TD-10: changed recovery input changes recommendation path deterministically", () => {
    const a = runScenario("TD-10").decision;
    const bCtx = baseCtx({
      recoveryStatus: "easier_session",
      formScore: 3,
      formHistorySufficient: true,
      weekday: 3,
      ranToday: false,
      recentRunCount: 8,
    });
    const evaluations = evaluateCoachRules(bCtx);
    const resolved = resolveCoachRecommendation(evaluations);
    const b = resolveTrainingDecision({
      decisionDate: "2026-12-02",
      calculationVersion: "1.0.0",
      coachPrimary: resolved.primary,
      coachEvaluations: evaluations,
      planWorkout: null,
      dq: {
        coachFeatureStatus: "ready",
        blockingLabels: [],
        missingInputs: [],
        dataSufficiency: "SUFFICIENT",
      },
      evidence: [],
    });
    expect(a.recommendation).not.toBe(b.recommendation);
    expect(["REST", "RECOVERY"]).toContain(b.recommendation);
  });
});
