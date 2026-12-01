import { describe, expect, it } from "vitest";
import { buildRacePlan } from "@/modules/race-goals/plan";

const today = new Date("2026-01-05T00:00:00Z"); // Monday

describe("buildRacePlan", () => {
  it("withholds a plan when the race date is in the past", () => {
    const plan = buildRacePlan({
      type: "10k",
      title: "Old race",
      raceDate: "2025-12-01",
      today,
      currentWeeklyKm: 20,
      longestRecentKm: 8,
      sampleRuns: 10,
    });
    expect(plan.available).toBe(false);
    expect(plan.reason).toMatch(/past/i);
  });

  it("builds weekly phases that end on race day", () => {
    const plan = buildRacePlan({
      type: "10k",
      title: "Spring 10K",
      raceDate: "2026-03-02",
      today,
      currentWeeklyKm: 25,
      longestRecentKm: 9,
      sampleRuns: 12,
    });

    expect(plan.available).toBe(true);
    expect(plan.weeks.length).toBe(plan.weeksToRace);
    const last = plan.weeks[plan.weeks.length - 1];
    expect(last.weekEnd).toBe("2026-03-02");

    const raceWorkout = plan.weeks
      .flatMap((w) => w.workouts)
      .find((wo) => wo.type === "race");
    expect(raceWorkout?.date).toBe("2026-03-02");
    expect(raceWorkout?.distanceKm).toBe(10);

    expect(plan.weeks.some((w) => w.phase === "taper")).toBe(true);
    expect(plan.peakWeeklyKm).toBeGreaterThanOrEqual(plan.currentWeeklyKm);
  });

  it("caps weekly volume growth and long runs for a marathon", () => {
    const plan = buildRacePlan({
      type: "marathon",
      title: "Fall marathon",
      raceDate: "2026-05-04",
      today,
      currentWeeklyKm: 40,
      longestRecentKm: 18,
      sampleRuns: 20,
    });
    expect(plan.peakWeeklyKm).toBeLessThanOrEqual(100);
    expect(plan.peakLongRunKm).toBeLessThanOrEqual(35);
    expect(plan.peakLongRunKm).toBeGreaterThanOrEqual(30);
  });

  it("uses conservative minimums for thin history", () => {
    const plan = buildRacePlan({
      type: "half_marathon",
      title: "First HM",
      raceDate: "2026-04-06",
      today,
      currentWeeklyKm: 0,
      longestRecentKm: 0,
      sampleRuns: 0,
    });
    expect(plan.available).toBe(true);
    expect(plan.dataBasis.dataSufficiency).toBe("insufficient");
    expect(plan.peakWeeklyKm).toBeGreaterThan(0);
    expect(plan.notes.join(" ")).toMatch(/thin running history/i);
  });

  it("asks for a distance when a custom goal has none", () => {
    const plan = buildRacePlan({
      type: "custom",
      title: "Metropolitan run",
      raceDate: "2026-03-02",
      today,
      currentWeeklyKm: 20,
      longestRecentKm: 8,
      sampleRuns: 6,
    });
    expect(plan.available).toBe(false);
    expect(plan.reason).toMatch(/target distance/i);
  });

  it("builds a plan for a custom goal with an explicit distance", () => {
    const plan = buildRacePlan({
      type: "custom",
      title: "15K tune-up",
      targetDistanceMeters: 15000,
      raceDate: "2026-03-02",
      today,
      currentWeeklyKm: 25,
      longestRecentKm: 9,
      sampleRuns: 12,
    });
    expect(plan.available).toBe(true);
    const raceWorkout = plan.weeks
      .flatMap((w) => w.workouts)
      .find((wo) => wo.type === "race");
    expect(raceWorkout?.distanceKm).toBe(15);
  });

  it("ramps long runs toward 15k instead of freezing at ~34% of weekly volume", () => {
    const plan = buildRacePlan({
      type: "custom",
      title: "15K",
      targetDistanceMeters: 15000,
      raceDate: "2026-03-23", // ~11 weeks from Jan 5
      today,
      currentWeeklyKm: 9.7,
      longestRecentKm: 10,
      sampleRuns: 12,
    });
    expect(plan.available).toBe(true);
    expect(plan.peakLongRunKm).toBeGreaterThanOrEqual(14);
    expect(plan.peakLongRunKm).toBeLessThanOrEqual(15);

    const buildLongs = plan.weeks
      .filter((w) => w.phase !== "race" && w.phase !== "taper")
      .map((w) => w.longRunKm);
    expect(Math.max(...buildLongs)).toBeGreaterThanOrEqual(14);

    // First build long should respect recent longest, not collapse to ~5 km.
    expect(buildLongs[0]).toBeGreaterThanOrEqual(9);
  });
});
