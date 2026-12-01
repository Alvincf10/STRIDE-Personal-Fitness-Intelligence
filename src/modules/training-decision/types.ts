export const TRAINING_RECOMMENDATIONS = [
  "REST",
  "EASY_RUN",
  "LONG_RUN",
  "TEMPO",
  "INTERVAL",
  "CROSS_TRAIN",
  "RECOVERY",
  "NO_RECOMMENDATION",
] as const;

export type TrainingRecommendation = (typeof TRAINING_RECOMMENDATIONS)[number];

export const DECISION_STATUSES = [
  "READY",
  "MODIFIED",
  "BLOCKED",
  "INSUFFICIENT_DATA",
] as const;

export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export type DecisionReason = {
  code: string;
  message: string;
  severity: "INFO" | "WARNING" | "BLOCKING";
};

export type DecisionEvidence = {
  source: string;
  metricKey: string;
  value?: number | string | boolean;
  unit?: string;
  observedAt?: string;
  calculationVersion?: string;
};

export type TrainingDecision = {
  /** Single-owner app; always "owner". */
  userId: string;
  decisionDate: string;
  recommendation: TrainingRecommendation;
  status: DecisionStatus;
  summary: string;
  reasons: DecisionReason[];
  evidence: DecisionEvidence[];
  allowedAlternatives: TrainingRecommendation[];
  blockedOptions: TrainingRecommendation[];
  dataSufficiency: {
    status: "SUFFICIENT" | "PARTIAL" | "INSUFFICIENT";
    missingInputs: string[];
  };
  conflicts: Array<{
    code: string;
    message: string;
    preferred: string;
    deferred: string;
  }>;
  triggeredRules: Array<{
    ruleId: string;
    ruleVersion: string;
    priority: number;
    safety: boolean;
  }>;
  planWorkoutType?: string | null;
  coachRuleId?: string | null;
  title?: string;
  description?: string;
  suggestedDistanceKm?: { min: number; max: number };
  suggestedDurationMinutes?: { min: number; max: number };
  suggestedZone?: string;
  ruleVersion: string;
  calculationVersion: string;
  generatedAt: string;
};

export type PlanDayHint = {
  type: string;
  title?: string;
  distanceKm?: number;
} | null;
