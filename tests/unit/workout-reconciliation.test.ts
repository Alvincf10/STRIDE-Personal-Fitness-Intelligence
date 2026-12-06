import { describe, expect, it } from "vitest";
import {
  buildPlannedVsActual,
  evaluateCompletion,
} from "@/modules/workout-reconciliation/evaluate";
import {
  decideMatchStatus,
  rankCandidates,
  scoreActivityMatch,
} from "@/modules/workout-reconciliation/matcher";
import type {
  ActivityCandidate,
  PlannedSession,
} from "@/modules/workout-reconciliation/types";

const session: PlannedSession = {
  fitnessGoalId: "goal1",
  sessionDate: "2026-12-01",
  plannedType: "easy",
  plannedTitle: "Easy Run",
  plannedDistanceMeters: 8000,
  plannedDurationSeconds: 3000,
  plannedPaceMinSecPerKm: 360,
  plannedPaceMaxSecPerKm: 400,
};

function act(
  id: string,
  overrides: Partial<ActivityCandidate> = {}
): ActivityCandidate {
  return {
    id,
    activityType: "running",
    startedAt: "2026-12-01T06:00:00.000Z",
    distanceMeters: 8200,
    durationSeconds: 3100,
    averagePaceSecPerKm: 378,
    averageHeartRateBpm: 140,
    ...overrides,
  };
}

describe("scoreActivityMatch", () => {
  it("does not complete on date alone", () => {
    const weak = scoreActivityMatch(session, act("a1", {
      distanceMeters: 2000,
      averagePaceSecPerKm: 520,
      durationSeconds: 900,
    }));
    expect(weak.confidence).toBeLessThan(0.72);
  });

  it("scores high when distance + pace align", () => {
    const strong = scoreActivityMatch(session, act("a2"));
    expect(strong.confidence).toBeGreaterThanOrEqual(0.72);
    expect(strong.method).not.toBe("none");
  });

  it("rejects non-running", () => {
    const score = scoreActivityMatch(
      session,
      act("a3", { activityType: "cycling" })
    );
    expect(score.confidence).toBe(0);
  });

  it("prefers exact garmin workout ref", () => {
    const score = scoreActivityMatch(
      { ...session, externalWorkoutId: "w-9" },
      act("a4", { rawExternalWorkoutId: "w-9" })
    );
    expect(score.method).toBe("garmin_workout_ref");
    expect(score.confidence).toBeGreaterThan(0.9);
  });
});

describe("decideMatchStatus", () => {
  it("flags ambiguous multi-candidate days for review", () => {
    const ranked = rankCandidates(session, [
      act("a1", { distanceMeters: 8100 }),
      act("a2", { distanceMeters: 7900, startedAt: "2026-12-01T08:00:00.000Z" }),
    ]);
    const decision = decideMatchStatus(ranked);
    expect(["needs_review", "matched"]).toContain(decision.status);
    if (ranked.length > 1 && Math.abs(ranked[0].confidence - ranked[1].confidence) < 0.12) {
      expect(decision.status).toBe("needs_review");
    }
  });

  it("marks missed when no candidates", () => {
    expect(decideMatchStatus([]).status).toBe("missed");
  });
});

describe("planned vs actual evaluation", () => {
  it("marks completed as planned when inside tolerance", () => {
    const activity = act("a1");
    const pva = buildPlannedVsActual(session, activity);
    const evaluation = evaluateCompletion(session, activity, pva);
    expect(evaluation.status).toBe("completed_as_planned");
    expect(evaluation.completionStatus).toBe("completed");
    expect(evaluation.insight).toBeTruthy();
  });

  it("marks partial when distance is far below plan", () => {
    const activity = act("a1", { distanceMeters: 3000, durationSeconds: 1200 });
    const pva = buildPlannedVsActual(session, activity);
    const evaluation = evaluateCompletion(session, activity, pva);
    expect(evaluation.status).toBe("partial_completion");
    expect(evaluation.completionStatus).toBe("partial");
  });

  it("does not invent insight without activity", () => {
    const evaluation = evaluateCompletion(session, null, null);
    expect(evaluation.status).toBe("not_completed");
    expect(evaluation.insight).toBeNull();
  });
});
