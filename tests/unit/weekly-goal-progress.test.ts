import { describe, expect, it } from "vitest";
import { resolveWeeklyGoalProgress } from "@/components/home/weekly-goal-progress";

describe("resolveWeeklyGoalProgress (FR-001)", () => {
  it("does not invent a goal when unset", () => {
    const view = resolveWeeklyGoalProgress({
      weeklyDistanceGoalKm: null,
      weekDistanceMeters: 11200,
      weekSummaryAvailable: true,
    });
    expect(view.hasGoal).toBe(false);
    expect(view.goalKm).toBeNull();
    expect(view.actualKm).toBeCloseTo(11.2);
    expect(view.percent).toBeNull();
  });

  it("treats zero or negative goal as unset", () => {
    expect(
      resolveWeeklyGoalProgress({
        weeklyDistanceGoalKm: 0,
        weekDistanceMeters: 5000,
        weekSummaryAvailable: true,
      }).hasGoal
    ).toBe(false);
  });

  it("shows unavailable actual when summary missing", () => {
    const view = resolveWeeklyGoalProgress({
      weeklyDistanceGoalKm: 20,
      weekDistanceMeters: null,
      weekSummaryAvailable: false,
    });
    expect(view.hasGoal).toBe(true);
    expect(view.actualKm).toBeNull();
    expect(view.percent).toBeNull();
  });

  it("computes under-target progress and remaining", () => {
    const view = resolveWeeklyGoalProgress({
      weeklyDistanceGoalKm: 20,
      weekDistanceMeters: 11200,
      weekSummaryAvailable: true,
    });
    expect(view.percent).toBe(56);
    expect(view.remainingKm).toBeCloseTo(8.8);
    expect(view.met).toBe(false);
  });

  it("marks goal met at or above 100%", () => {
    const exact = resolveWeeklyGoalProgress({
      weeklyDistanceGoalKm: 20,
      weekDistanceMeters: 20000,
      weekSummaryAvailable: true,
    });
    expect(exact.met).toBe(true);
    expect(exact.percent).toBe(100);
    expect(exact.remainingKm).toBe(0);

    const over = resolveWeeklyGoalProgress({
      weeklyDistanceGoalKm: 20,
      weekDistanceMeters: 25000,
      weekSummaryAvailable: true,
    });
    expect(over.met).toBe(true);
    expect(over.percent).toBe(125);
    expect(over.remainingKm).toBe(0);
  });

  it("allows honest zero km when summary is available", () => {
    const view = resolveWeeklyGoalProgress({
      weeklyDistanceGoalKm: 20,
      weekDistanceMeters: 0,
      weekSummaryAvailable: true,
    });
    expect(view.actualKm).toBe(0);
    expect(view.percent).toBe(0);
  });
});
