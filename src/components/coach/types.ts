export type DailySuggestion = {
  ruleId: string;
  ruleVersion: string;
  priority?: number;
  safety?: boolean;
  workoutType: string;
  title: string;
  description: string;
  suggestedDistanceKm?: { min: number; max: number };
  suggestedDurationMinutes?: { min: number; max: number };
  suggestedZone?: string;
  severity: string;
  dataSufficiency: string;
  confidence: string;
  evidence: Array<{ metric: string; value: number | string; unit?: string }>;
  supportingInsights?: Array<{
    ruleId: string;
    title: string;
    description: string;
    severity: string;
  }>;
  generatedAt: string;
};

export type CalendarDay = {
  date: string;
  completed: Array<{
    id: string;
    name?: string;
    distanceMeters?: number;
    durationSeconds?: number;
  }>;
  planned: { workoutType: string; title: string; source: string };
  evaluation: string;
  evaluationNote: string;
};

export type CalendarResponse = {
  suggestion: DailySuggestion;
  secondaryInsights: Array<{
    _id: string;
    ruleId: string;
    title: string;
    description: string;
    severity: string;
  }>;
  calendar: CalendarDay[];
  evaluationSummary: {
    matched: number;
    restKept: number;
    missed: number;
    unplanned: number;
    adherencePct: number | null;
    calculationVersion: string;
  };
};

export type TrainingDecisionView = {
  recommendation: string;
  status: string;
  summary: string;
  title?: string;
  description?: string;
  ruleVersion: string;
  calculationVersion: string;
  allowedAlternatives: string[];
  blockedOptions: string[];
  reasons: Array<{ code: string; message: string; severity: string }>;
  conflicts: Array<{ code: string; message: string }>;
  dataSufficiency: { status: string; missingInputs: string[] };
  suggestedDistanceKm?: { min: number; max: number };
  suggestedDurationMinutes?: { min: number; max: number };
  suggestedZone?: string;
};

export type DecisionHistoryItem = {
  id: string;
  decisionDate: string;
  recommendation: string;
  status: string;
  summary: string;
  title?: string;
  reasons: Array<{ code: string; message: string; severity: string }>;
  ruleVersion: string;
  generatedAt: string;
  invalidatedAt: string | null;
  isLatest: boolean;
  userOutcome?: {
    status?: string;
    notedAt?: string;
    note?: string;
  } | null;
};

export type PrescriptionToday = {
  pace: {
    available: boolean;
    minSecPerKm: number | null;
    maxSecPerKm: number | null;
  };
  heartRate: {
    available: boolean;
    zone: number | null;
    zoneLabel: string | null;
    minBpm: number | null;
    maxBpm: number | null;
  };
  suggestedDistanceKm: { min: number; max: number } | null;
  suggestedDurationMinutes: { min: number; max: number } | null;
  dataSufficiency: string;
  decisionGate: {
    allowed: boolean;
    blockedReason: string | null;
  };
  limitations: string[];
};
