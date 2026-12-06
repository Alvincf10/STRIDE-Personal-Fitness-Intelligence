export type MatchStatus =
  | "pending"
  | "matched"
  | "completed"
  | "partial"
  | "needs_review"
  | "missed"
  | "unmatched"
  | "rejected";

export type MatchingMethod =
  | "garmin_workout_ref"
  | "execution_metadata"
  | "date_type_target"
  | "manual"
  | "none";

export type EvaluationStatus =
  | "completed_as_planned"
  | "completed_with_deviation"
  | "partial_completion"
  | "not_completed"
  | "insufficient_evidence";

export type PlannedSession = {
  fitnessGoalId?: string | null;
  trainingWorkoutId?: string | null;
  sessionDate: string;
  plannedType: string;
  plannedTitle?: string;
  plannedDistanceMeters?: number | null;
  plannedDurationSeconds?: number | null;
  plannedPaceMinSecPerKm?: number | null;
  plannedPaceMaxSecPerKm?: number | null;
  plannedHrMin?: number | null;
  plannedHrMax?: number | null;
  externalWorkoutId?: string | null;
};

export type ActivityCandidate = {
  id: string;
  garminActivityId?: string;
  activityType: string;
  startedAt: string;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  averagePaceSecPerKm?: number | null;
  averageHeartRateBpm?: number | null;
  activityName?: string | null;
  rawExternalWorkoutId?: string | null;
};

export type MetricCompare = {
  planned: number | null;
  actual: number | null;
  unit: string | null;
  delta: number | null;
  withinTarget: boolean | null;
};

export type MatchScore = {
  activityId: string;
  confidence: number;
  method: MatchingMethod;
  reasons: string[];
};

export type PlannedVsActual = {
  distance: MetricCompare;
  duration: MetricCompare;
  pace: MetricCompare;
  heartRate: MetricCompare;
  intervals: MetricCompare;
};

export type EvaluationResult = {
  status: EvaluationStatus;
  reasons: string[];
  insight: string | null;
  completionStatus: "completed" | "partial" | "matched" | "missed";
};
