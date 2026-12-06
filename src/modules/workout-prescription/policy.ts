import type { PrescriptionWorkoutType } from "./types";
import type { TrainingRecommendation } from "@/modules/training-decision/types";

/** Default HR zone guidance (policy, not invented BPM). */
export const WORKOUT_HR_ZONE_POLICY: Record<
  PrescriptionWorkoutType,
  { zone: number; priority: "primary" | "secondary"; role: string }
> = {
  easy: { zone: 2, priority: "primary", role: "primary_hr" },
  long_run: { zone: 2, priority: "primary", role: "primary_hr" },
  recovery: { zone: 1, priority: "primary", role: "primary_hr" },
  tempo: { zone: 4, priority: "secondary", role: "secondary_hr" },
  interval: { zone: 5, priority: "secondary", role: "monitor_hr" },
  race_pace: { zone: 4, priority: "secondary", role: "secondary_hr" },
  custom: { zone: 2, priority: "secondary", role: "guidance" },
};

/**
 * Relative pace bands from personal easy / quality / race anchors.
 * Slower = higher sec/km. Applied only when anchors exist from evidence.
 */
export const PACE_BAND_POLICY: Record<
  PrescriptionWorkoutType,
  {
    anchor: "easy" | "quality" | "race";
    /** Multiply anchor: >1 = slower. */
    minFactor: number;
    maxFactor: number;
    pacePriority: "primary" | "secondary";
  }
> = {
  recovery: {
    anchor: "easy",
    minFactor: 1.06,
    maxFactor: 1.14,
    pacePriority: "secondary",
  },
  easy: {
    anchor: "easy",
    minFactor: 0.98,
    maxFactor: 1.06,
    pacePriority: "secondary",
  },
  long_run: {
    anchor: "easy",
    minFactor: 0.97,
    maxFactor: 1.08,
    pacePriority: "secondary",
  },
  tempo: {
    anchor: "quality",
    minFactor: 0.97,
    maxFactor: 1.03,
    pacePriority: "primary",
  },
  interval: {
    anchor: "quality",
    minFactor: 0.92,
    maxFactor: 0.98,
    pacePriority: "primary",
  },
  race_pace: {
    anchor: "race",
    minFactor: 0.98,
    maxFactor: 1.02,
    pacePriority: "primary",
  },
  custom: {
    anchor: "easy",
    minFactor: 0.98,
    maxFactor: 1.06,
    pacePriority: "secondary",
  },
};

export function intensityClassFor(
  workoutType: PrescriptionWorkoutType
): "easy" | "moderate" | "hard" | "rest" {
  switch (workoutType) {
    case "recovery":
    case "easy":
      return "easy";
    case "long_run":
    case "custom":
      return "moderate";
    case "tempo":
    case "interval":
    case "race_pace":
      return "hard";
  }
}

export function mapPrescriptionToRecommendation(
  workoutType: PrescriptionWorkoutType
): TrainingRecommendation {
  switch (workoutType) {
    case "easy":
      return "EASY_RUN";
    case "long_run":
      return "LONG_RUN";
    case "tempo":
      return "TEMPO";
    case "interval":
      return "INTERVAL";
    case "recovery":
      return "RECOVERY";
    case "race_pace":
      return "TEMPO";
    case "custom":
      return "EASY_RUN";
  }
}

export function parseWorkoutType(
  raw: string | null | undefined
): PrescriptionWorkoutType | null {
  if (!raw) return null;
  const key = raw.toLowerCase().trim().replace(/\s+/g, "_");
  switch (key) {
    case "easy":
    case "easy_run":
      return "easy";
    case "long":
    case "long_run":
      return "long_run";
    case "tempo":
    case "tempo_run":
      return "tempo";
    case "interval":
    case "intervals":
    case "interval_run":
      return "interval";
    case "recovery":
    case "recovery_run":
      return "recovery";
    case "race":
    case "race_pace":
      return "race_pace";
    case "custom":
    case "custom_workout":
      return "custom";
    default:
      return null;
  }
}
