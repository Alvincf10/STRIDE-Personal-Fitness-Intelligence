import { describe, expect, it } from "vitest";
import {
  adjustPlanWeek,
  validateAdjustment,
  type PlanWeek,
} from "@/modules/ai/adaptive";

function week(): PlanWeek {
  return {
    index: 0,
    phase: "build",
    weekStart: "2026-12-01",
    weekEnd: "2026-12-07",
    targetVolumeKm: 24,
    longRunKm: 12,
    workouts: [
      {
        date: "2026-12-01",
        weekday: 1,
        type: "easy",
        title: "Easy",
        distanceKm: 5,
        zone: "Zone 2",
      },
      {
        date: "2026-12-03",
        weekday: 3,
        type: "tempo",
        title: "Tempo",
        distanceKm: 7,
        zone: "Zone 3–4",
      },
      {
        date: "2026-12-06",
        weekday: 6,
        type: "long_run",
        title: "Long run",
        distanceKm: 12,
        zone: "Zone 2",
      },
    ],
  };
}

describe("adjustPlanWeek", () => {
  it("reduces volume and removes intensity when recovery needs an easier session", () => {
    const adjustment = adjustPlanWeek(week(), {
      recoveryStatus: "easier_session",
      formScore: null,
      missedSessions: 0,
    });

    expect(adjustment.proposedWeeklyKm).toBeLessThan(
      adjustment.plannedWeeklyKm
    );
    expect(
      adjustment.proposedWorkouts.some(
        (workout) => workout.proposedType === "tempo"
      )
    ).toBe(false);
    expect(
      adjustment.safetyChecks.filter((check) => check.status === "fail")
    ).toHaveLength(0);
  });

  it("removes intensity when form is deeply negative", () => {
    const adjustment = adjustPlanWeek(week(), {
      recoveryStatus: "ok",
      formScore: -18,
      missedSessions: 0,
    });

    expect(
      adjustment.proposedWorkouts.some((workout) =>
        ["tempo", "interval"].includes(workout.proposedType)
      )
    ).toBe(false);
    expect(adjustment.proposedWeeklyKm).toBeLessThan(
      adjustment.plannedWeeklyKm
    );
  });

  it("leaves the plan unchanged when conditions are normal", () => {
    const adjustment = adjustPlanWeek(week(), {
      recoveryStatus: "ok",
      formScore: 1,
      missedSessions: 0,
    });

    expect(adjustment.changes).toHaveLength(0);
    expect(adjustment.proposedWeeklyKm).toBe(adjustment.plannedWeeklyKm);
    expect(
      adjustment.safetyChecks.every((check) => check.status !== "fail")
    ).toBe(true);
  });

  it("prevents back-to-back quality sessions", () => {
    const plan = week();
    plan.workouts[0] = {
      ...plan.workouts[0],
      type: "tempo",
      title: "Tempo",
    };
    plan.workouts[1] = {
      ...plan.workouts[1],
      date: "2026-12-02",
      weekday: 2,
      type: "interval",
    };
    const adjustment = adjustPlanWeek(plan, {
      recoveryStatus: "ok",
      formScore: 2,
      missedSessions: 0,
    });

    const types = adjustment.proposedWorkouts.map(
      (workout) => workout.proposedType
    );
    expect(types[0]).toBe("tempo");
    expect(types[1]).toBe("easy");
  });
});

describe("validateAdjustment", () => {
  it("fails when weekly volume increases more than 10%", () => {
    const checks = validateAdjustment({
      plannedWeeklyKm: 20,
      proposedWeeklyKm: 24,
      proposedWorkouts: [
        { type: "easy", proposedType: "easy", proposedDistanceKm: 24 },
      ],
      constraints: { recoveryStatus: "ok", formScore: 0, missedSessions: 0 },
    });
    const volume = checks.find((check) => check.id === "volume_increase_cap");
    expect(volume?.status).toBe("fail");
  });

  it("fails when intensity is proposed during deep fatigue", () => {
    const checks = validateAdjustment({
      plannedWeeklyKm: 20,
      proposedWeeklyKm: 20,
      proposedWorkouts: [
        { type: "tempo", proposedType: "tempo", proposedDistanceKm: 8 },
      ],
      constraints: {
        recoveryStatus: "ok",
        formScore: -15,
        missedSessions: 0,
      },
    });
    const fatigue = checks.find((check) => check.id === "fatigue_no_intensity");
    expect(fatigue?.status).toBe("fail");
  });
});
