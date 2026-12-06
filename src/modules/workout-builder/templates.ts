import type { WorkoutPrescription } from "@/modules/workout-prescription";
import type { PrescriptionWorkoutType } from "@/modules/workout-prescription";
import type { WorkoutStep, WorkoutStepTarget } from "./types";

function paceTarget(
  prescription: WorkoutPrescription,
  priority: "primary" | "secondary" = "primary"
): WorkoutStepTarget | null {
  if (!prescription.pace.available) return null;
  return {
    type: "pace",
    min: prescription.pace.minSecPerKm,
    max: prescription.pace.maxSecPerKm,
    zone: null,
    unit: "sec_per_km",
    priority,
  };
}

function hrTarget(
  prescription: WorkoutPrescription,
  priority: "primary" | "secondary" = "primary"
): WorkoutStepTarget | null {
  if (!prescription.heartRate.available) return null;
  if (
    prescription.heartRate.minBpm != null &&
    prescription.heartRate.maxBpm != null
  ) {
    return {
      type: "hr_range",
      min: prescription.heartRate.minBpm,
      max: prescription.heartRate.maxBpm,
      zone: prescription.heartRate.zone,
      unit: "bpm",
      priority,
    };
  }
  if (prescription.heartRate.zone != null) {
    return {
      type: "hr_zone",
      min: null,
      max: null,
      zone: prescription.heartRate.zone,
      unit: null,
      priority,
    };
  }
  return null;
}

function primaryTarget(
  prescription: WorkoutPrescription,
  prefer: "pace" | "hr"
): WorkoutStepTarget | null {
  if (prefer === "pace") {
    return (
      paceTarget(prescription, "primary") ??
      hrTarget(prescription, "primary")
    );
  }
  return (
    hrTarget(prescription, "primary") ??
    paceTarget(prescription, "primary")
  );
}

function easyGuidanceTarget(prescription: WorkoutPrescription): WorkoutStepTarget | null {
  return (
    hrTarget(prescription, "primary") ??
    paceTarget(prescription, "secondary")
  );
}

function distanceMetersFromKmHint(
  prescription: WorkoutPrescription,
  fallbackKm: number
): number {
  const mid =
    prescription.suggestedDistanceKm != null
      ? (prescription.suggestedDistanceKm.min +
          prescription.suggestedDistanceKm.max) /
        2
      : fallbackKm;
  return Math.round(mid * 1000);
}

function durationSecondsFromHint(
  prescription: WorkoutPrescription,
  fallbackMinutes: number
): number {
  const mid =
    prescription.suggestedDurationMinutes != null
      ? (prescription.suggestedDurationMinutes.min +
          prescription.suggestedDurationMinutes.max) /
        2
      : fallbackMinutes;
  return Math.round(mid * 60);
}

export function buildTemplateSteps(
  workoutType: PrescriptionWorkoutType,
  prescription: WorkoutPrescription
): WorkoutStep[] {
  const warmup: WorkoutStep = {
    type: "warmup",
    durationType: "time",
    durationValue: 10 * 60,
    target: easyGuidanceTarget(prescription),
    instruction: "Warm-up easy",
  };
  const cooldown: WorkoutStep = {
    type: "cooldown",
    durationType: "time",
    durationValue: 10 * 60,
    target: easyGuidanceTarget(prescription),
    instruction: "Cool-down easy",
  };

  switch (workoutType) {
    case "easy":
    case "custom": {
      const meters = distanceMetersFromKmHint(prescription, 8);
      return [
        warmup,
        {
          type: "run",
          durationType: "distance",
          durationValue: meters,
          target: primaryTarget(prescription, "hr"),
          instruction: "Easy run — keep effort conversational",
        },
        cooldown,
      ];
    }
    case "recovery": {
      const meters = distanceMetersFromKmHint(prescription, 5);
      return [
        {
          type: "run",
          durationType: "distance",
          durationValue: meters,
          target: primaryTarget(prescription, "hr"),
          instruction: "Recovery run — very easy",
        },
      ];
    }
    case "long_run": {
      const meters = distanceMetersFromKmHint(prescription, 14);
      return [
        warmup,
        {
          type: "run",
          durationType: "distance",
          durationValue: meters,
          target: primaryTarget(prescription, "hr"),
          instruction: "Long run — mostly easy",
        },
        cooldown,
      ];
    }
    case "tempo": {
      const tempoSeconds = durationSecondsFromHint(prescription, 20);
      return [
        warmup,
        {
          type: "run",
          durationType: "time",
          durationValue: tempoSeconds,
          target: primaryTarget(prescription, "pace"),
          instruction: "Tempo — steady hard",
        },
        cooldown,
      ];
    }
    case "interval": {
      return [
        warmup,
        {
          type: "repeat",
          durationType: "open",
          durationValue: null,
          target: null,
          instruction: "Repeat push + recovery",
          repeatCount: 5,
          steps: [
            {
              type: "interval",
              durationType: "time",
              durationValue: 120,
              target: primaryTarget(prescription, "pace"),
              instruction: "Push",
            },
            {
              type: "recovery",
              durationType: "time",
              durationValue: 60,
              target: easyGuidanceTarget(prescription),
              instruction: "Easy jog recovery",
            },
          ],
        },
        cooldown,
      ];
    }
    case "race_pace": {
      const meters = distanceMetersFromKmHint(prescription, 6);
      return [
        warmup,
        {
          type: "run",
          durationType: "distance",
          durationValue: meters,
          target: primaryTarget(prescription, "pace"),
          instruction: "Race-pace segment",
        },
        cooldown,
      ];
    }
  }
}

export function defaultWorkoutName(
  workoutType: PrescriptionWorkoutType,
  sessionDate?: string | null
): string {
  const labels: Record<PrescriptionWorkoutType, string> = {
    easy: "Easy Run",
    long_run: "Long Run",
    tempo: "Tempo Run",
    interval: "Interval Run",
    recovery: "Recovery Run",
    race_pace: "Race Pace",
    custom: "Custom Workout",
  };
  const base = labels[workoutType];
  return sessionDate ? `${base} · ${sessionDate}` : base;
}
