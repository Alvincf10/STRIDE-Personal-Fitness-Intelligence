/**
 * Lightweight integration-style contracts without Mongo:
 * sync-quality → calculation metadata → coach priority → AI safety/revalidation.
 */
import { describe, expect, it } from "vitest";
import { toCanonicalReadinessStatus } from "@/modules/data-quality/status";
import { listCalculationMetrics } from "@/modules/calculation-engine";
import {
  evaluateCoachRules,
  resolveCoachRecommendation,
} from "@/modules/running-coach/rules-registry";
import { detectCoachConflict } from "@/modules/ai/conflict";
import { revalidateProposalAgainstConstraints } from "@/modules/ai/adaptive";
import { runAiEvaluationHarness } from "@/modules/ai/eval/harness";
import {
  VOLUME_PROPOSAL_CAP_PERCENT,
  VOLUME_REVIEW_THRESHOLD_PERCENT,
} from "@/modules/recommendations/volume-guards";

describe("STRIDE reliability pipeline contracts", () => {
  it("maps DQ → calculation catalog → coach → AI safety in order", () => {
    expect(toCanonicalReadinessStatus("limited")).toBe("partial");
    expect(listCalculationMetrics().some((m) => m.metricId === "form")).toBe(
      true
    );

    const resolved = resolveCoachRecommendation(
      evaluateCoachRules({
        recoveryStatus: "easier_session",
        formScore: -20,
        formHistorySufficient: true,
        zone2Percent: 40,
        zone2EligibleCount: 2,
        ranToday: false,
        daysSinceLast: 1,
        recentRunCount: 5,
        weekday: 2,
        volumeRule: {
          ruleId: "RUN-003",
          ruleVersion: "1.0.0",
          status: "not_triggered",
          explanation: "ok",
          evidence: [],
        },
        weeklyBaselineKm: 30,
        evidence: [{ metric: "recoveryStatus", value: "easier_session" }],
      })
    );
    expect(resolved.primary.ruleId).toBe("COACH-REC-001");
    expect(resolved.primary.safety).toBe(true);

    const conflict = detectCoachConflict({
      coach: {
        ruleId: resolved.primary.ruleId,
        ruleVersion: resolved.primary.ruleVersion,
        priority: resolved.primary.priority,
        safety: true,
        workoutType: "rest",
        title: "Rest",
        description: "Rest",
        confidence: "medium",
        dataSufficiency: "sufficient",
      },
      aiAnswer: "Do hard intervals and tempo today.",
      language: "en",
    });
    expect(conflict?.hasConflict).toBe(true);

    const revalidation = revalidateProposalAgainstConstraints({
      snapshot: {
        plannedWeeklyKm: 40,
        proposedWeeklyKm: 42,
        proposedWorkouts: [
          { type: "tempo", proposedType: "tempo", proposedDistanceKm: 10 },
          { type: "easy", proposedType: "easy", proposedDistanceKm: 12 },
          { type: "long_run", proposedType: "long_run", proposedDistanceKm: 20 },
        ],
        constraints: {
          recoveryStatus: "ok",
          formScore: 0,
          missedSessions: 0,
        },
      },
      currentConstraints: {
        recoveryStatus: "easier_session",
        formScore: -18,
        missedSessions: 2,
      },
    });
    expect(revalidation.ok).toBe(false);

    expect(VOLUME_REVIEW_THRESHOLD_PERCENT).toBeGreaterThan(
      VOLUME_PROPOSAL_CAP_PERCENT
    );

    const evalReport = runAiEvaluationHarness();
    expect(evalReport.failed).toBe(0);
  });
});
