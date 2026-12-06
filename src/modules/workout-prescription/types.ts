/**
 * Adaptive Workout Prescription types (Phase 1 / PRD phase3 §4).
 * Numbers come from evidence only — never fabricated.
 */

export const PRESCRIPTION_WORKOUT_TYPES = [
  "easy",
  "long_run",
  "tempo",
  "interval",
  "recovery",
  "race_pace",
  "custom",
] as const;

export type PrescriptionWorkoutType =
  (typeof PRESCRIPTION_WORKOUT_TYPES)[number];

export type PaceTargetPriority = "primary" | "secondary";

export type PacePrescription = {
  available: boolean;
  unit: "sec_per_km";
  minSecPerKm: number | null;
  maxSecPerKm: number | null;
  priority: PaceTargetPriority;
  source: string | null;
  reasoningCode: string;
  confidence: "high" | "medium" | "low" | "insufficient";
  performanceWindow: { start: string; end: string; label: string } | null;
  evidenceRefs: Array<{ id: string; kind: string; label?: string }>;
  limitations: string[];
};

export type HrPrescription = {
  available: boolean;
  zone: number | null;
  zoneLabel: string | null;
  minBpm: number | null;
  maxBpm: number | null;
  priority: PaceTargetPriority;
  source: string | null;
  reasoningCode: string;
  limitations: string[];
};

export type PrescriptionSufficiency =
  | "sufficient"
  | "limited"
  | "insufficient";

export type WorkoutPrescription = {
  workoutType: PrescriptionWorkoutType;
  intensityClass: "easy" | "moderate" | "hard" | "rest" | "unavailable";
  pace: PacePrescription;
  heartRate: HrPrescription;
  suggestedDistanceKm: { min: number; max: number } | null;
  suggestedDurationMinutes: { min: number; max: number } | null;
  dataSufficiency: PrescriptionSufficiency;
  calculationVersion: string;
  decisionGate: {
    allowed: boolean;
    decisionStatus: string | null;
    recommendation: string | null;
    blockedReason: string | null;
    allowedAlternatives: string[];
  };
  limitations: string[];
  generatedAt: string;
};

export type EligiblePaceSample = {
  id: string;
  startedAt: string;
  distanceMeters: number;
  paceSecPerKm: number;
  averageHeartRateBpm?: number;
};

export type PaceEvidenceBundle = {
  windowDays: number;
  samples: EligiblePaceSample[];
  easyPaceSecPerKm: number | null;
  qualityPaceSecPerKm: number | null;
  racePaceSecPerKm: number | null;
  sourceCodes: string[];
  evidenceRefs: Array<{ id: string; kind: string; label?: string }>;
  performanceWindow: { start: string; end: string; label: string } | null;
};
