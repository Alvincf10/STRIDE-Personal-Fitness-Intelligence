import { describe, expect, it } from "vitest";
import { applyApprovedAdjustment } from "@/modules/race-goals/service";
import type { RacePlan } from "@/modules/race-goals/plan";

function plan(): RacePlan {
  return {
    available: true,
    title: "Half marathon",
    raceDate: "2027-01-10",
    targetDistanceMeters: 21097.5,
    daysToRace: 42,
    weeksToRace: 6,
    currentWeeklyKm: 20,
    longestRecentKm: 10,
    peakWeeklyKm: 30,
    peakLongRunKm: 14,
    dataBasis: {
      sampleRuns: 12,
      windowDays: 28,
      dataSufficiency: "sufficient",
    },
    weeks: [
      {
        index: 0,
        phase: "build",
        weekStart: "2026-12-01",
        weekEnd: "2026-12-07",
        targetVolumeKm: 22,
        longRunKm: 12,
        isCutback: false,
        workouts: [
          {
            date: "2026-12-01",
            weekday: 1,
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
      },
      {
        index: 1,
        phase: "peak",
        weekStart: "2026-12-08",
        weekEnd: "2026-12-14",
        targetVolumeKm: 30,
        longRunKm: 14,
        isCutback: false,
        workouts: [
          {
            date: "2026-12-10",
            weekday: 3,
            type: "interval",
            title: "Intervals",
            distanceKm: 8,
            zone: "Zone 4",
          },
        ],
      },
    ],
    notes: [],
    generatedAt: "2026-11-29T00:00:00.000Z",
  };
}

describe("applyApprovedAdjustment", () => {
  it("applies approved distance and type changes and recomputes totals", () => {
    const adjusted = applyApprovedAdjustment(plan(), {
      goalId: "goal",
      summary: "Ease off this week",
      decidedAt: new Date("2026-11-29T10:00:00.000Z"),
      changes: [
        { date: "2026-12-01", field: "type", to: "easy" },
        { date: "2026-12-01", field: "zone", to: "Zone 2" },
        { date: "2026-12-01", field: "distanceKm", to: "5" },
        { date: "2026-12-06", field: "distanceKm", to: "9.5" },
      ],
    });

    const firstWeek = adjusted.weeks[0];
    expect(firstWeek.workouts[0]).toMatchObject({
      type: "easy",
      zone: "Zone 2",
      distanceKm: 5,
    });
    expect(firstWeek.workouts[1].distanceKm).toBe(9.5);
    expect(firstWeek.targetVolumeKm).toBe(14.5);
    expect(adjusted.appliedAdjustment).toEqual({
      id: "",
      summary: "Ease off this week",
      approvedAt: "2026-11-29T10:00:00.000Z",
      changesApplied: 4,
    });
  });

  it("ignores invalid workout types and missing changes", () => {
    const adjusted = applyApprovedAdjustment(plan(), {
      goalId: "goal",
      summary: "No-op",
      decidedAt: null,
      changes: [{ date: "2026-12-10", field: "type", to: "sprint" }],
    });
    expect(adjusted.weeks[1].workouts[0].type).toBe("interval");
    expect(adjusted.appliedAdjustment.changesApplied).toBe(0);
  });

  it("keeps the original plan when there are no changes", () => {
    const original = plan();
    const adjusted = applyApprovedAdjustment(original, {
      goalId: "goal",
      summary: "Approved with no changes",
      decidedAt: null,
      changes: [],
    });
    expect(adjusted.weeks).toEqual(original.weeks);
    expect(adjusted.peakWeeklyKm).toBe(original.peakWeeklyKm);
    expect(adjusted.appliedAdjustment.changesApplied).toBe(0);
  });
});
