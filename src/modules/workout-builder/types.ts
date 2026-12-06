import type {
  PrescriptionWorkoutType,
  WorkoutPrescription,
} from "@/modules/workout-prescription";

export type StepTargetType = "pace" | "hr_zone" | "hr_range" | "open";

export type WorkoutStepTarget = {
  type: StepTargetType;
  min: number | null;
  max: number | null;
  zone: number | null;
  unit: string | null;
  priority: "primary" | "secondary";
};

export type WorkoutStep = {
  type: "warmup" | "run" | "interval" | "recovery" | "rest" | "cooldown" | "repeat";
  durationType: "time" | "distance" | "open";
  durationValue: number | null;
  target: WorkoutStepTarget | null;
  instruction: string | null;
  repeatCount?: number | null;
  steps?: WorkoutStep[];
};

export type StructuredWorkoutDraft = {
  type: PrescriptionWorkoutType;
  name: string;
  steps: WorkoutStep[];
  plannedDistanceMeters: number | null;
  plannedDurationSeconds: number | null;
  prescription: WorkoutPrescription;
};

export type WorkoutValidationIssue = {
  code: string;
  message: string;
  path?: string;
};
