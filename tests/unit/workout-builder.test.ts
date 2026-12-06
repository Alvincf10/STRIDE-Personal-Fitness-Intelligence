import { describe, expect, it } from "vitest";
import { buildStructuredWorkout } from "@/modules/workout-builder/service";
import { buildTemplateSteps } from "@/modules/workout-builder/templates";
import {
  estimateWorkoutTotals,
  validateWorkoutSteps,
} from "@/modules/workout-builder/validation";
import type { WorkoutPrescription } from "@/modules/workout-prescription";

function mockPrescription(
  overrides?: Partial<WorkoutPrescription>
): WorkoutPrescription {
  return {
    workoutType: "interval",
    intensityClass: "hard",
    pace: {
      available: true,
      unit: "sec_per_km",
      minSecPerKm: 300,
      maxSecPerKm: 320,
      priority: "primary",
      source: "test",
      reasoningCode: "test",
      confidence: "medium",
      performanceWindow: null,
      evidenceRefs: [],
      limitations: [],
    },
    heartRate: {
      available: true,
      zone: 2,
      zoneLabel: "Zone 2",
      minBpm: 114,
      maxBpm: 132,
      priority: "primary",
      source: "hr_zone_settings",
      reasoningCode: "test",
      limitations: [],
    },
    suggestedDistanceKm: { min: 8, max: 10 },
    suggestedDurationMinutes: { min: 40, max: 50 },
    dataSufficiency: "sufficient",
    calculationVersion: "1.0.0",
    decisionGate: {
      allowed: true,
      decisionStatus: "READY",
      recommendation: "INTERVAL",
      blockedReason: null,
      allowedAlternatives: [],
    },
    limitations: [],
    generatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("validateWorkoutSteps", () => {
  it("requires execution steps", () => {
    expect(validateWorkoutSteps([])[0]?.code).toBe("no_steps");
  });

  it("rejects inverted target ranges", () => {
    const issues = validateWorkoutSteps([
      {
        type: "run",
        durationType: "time",
        durationValue: 60,
        target: {
          type: "pace",
          min: 400,
          max: 300,
          zone: null,
          unit: "sec_per_km",
          priority: "primary",
        },
        instruction: null,
      },
    ]);
    expect(issues.some((i) => i.code === "inverted_target_range")).toBe(true);
  });

  it("validates repeat blocks", () => {
    const ok = validateWorkoutSteps([
      {
        type: "repeat",
        durationType: "open",
        durationValue: null,
        target: null,
        instruction: null,
        repeatCount: 5,
        steps: [
          {
            type: "interval",
            durationType: "time",
            durationValue: 120,
            target: null,
            instruction: "Push",
          },
        ],
      },
    ]);
    expect(ok).toEqual([]);

    const bad = validateWorkoutSteps([
      {
        type: "repeat",
        durationType: "open",
        durationValue: null,
        target: null,
        instruction: null,
        repeatCount: 0,
        steps: [],
      },
    ]);
    expect(bad.map((i) => i.code)).toEqual(
      expect.arrayContaining(["invalid_repeat_count", "empty_repeat_block"])
    );
  });
});

describe("templates + totals", () => {
  it("builds interval workout with repeat block", () => {
    const steps = buildTemplateSteps("interval", mockPrescription());
    expect(steps.some((s) => s.type === "warmup")).toBe(true);
    expect(steps.some((s) => s.type === "repeat")).toBe(true);
    expect(steps.some((s) => s.type === "cooldown")).toBe(true);
    expect(validateWorkoutSteps(steps)).toEqual([]);

    const totals = estimateWorkoutTotals(steps);
    // 10m wu + 5*(2m+1m) + 10m cd = 35 minutes
    expect(totals.plannedDurationSeconds).toBe(35 * 60);
  });

  it("builds structured draft from prescription", () => {
    const draft = buildStructuredWorkout({
      workoutType: "easy",
      prescription: mockPrescription({ workoutType: "easy" }),
      sessionDate: "2026-12-05",
    });
    expect(draft.name).toContain("Easy Run");
    expect(draft.steps.length).toBeGreaterThanOrEqual(2);
    expect(draft.plannedDistanceMeters).toBeGreaterThan(0);
  });
});
