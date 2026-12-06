export type HomeOverview = {
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  activityCount: number;
  averagePaceSecPerKm?: number;
  averageHeartRateBpm?: number;
  weeklyDistanceTrend: Array<{ weekStart: string; distanceMeters: number }>;
  recentActivities: Array<{
    _id: string;
    activityName?: string;
    startedAt: string;
    distanceMeters?: number;
    durationSeconds?: number;
    averagePaceSecPerKm?: number;
    averageHeartRateBpm?: number;
  }>;
};

export type HomeSyncStatus = {
  lastSuccessfulSyncAt: string | null;
};

export type HomeDataQuality = {
  summary: {
    activitySyncStatus: string;
    healthSyncStatus: string;
    lastActivitySyncAt: string | null;
    lastHealthSyncAt: string | null;
    featuresBlocked: number;
    hrSampleActivities: number;
    dailyMetricDays: number;
  };
  readiness?: Array<{
    featureId: string;
    label: string;
    status: string;
    nextAction?: string | null;
  }>;
};

export type HomeTrainingDecision = {
  recommendation: string;
  status: string;
  summary: string;
  title?: string;
  description?: string;
  ruleVersion: string;
  calculationVersion?: string;
  reasons: Array<{ code: string; message: string; severity: string }>;
  evidence?: Array<{
    source: string;
    metricKey: string;
    value?: number | string | boolean;
    unit?: string;
  }>;
  dataSufficiency: { status: string; missingInputs?: string[] };
  suggestedDistanceKm?: { min: number; max: number };
  suggestedDurationMinutes?: { min: number; max: number };
  suggestedZone?: string;
  blockedOptions?: string[];
  conflicts?: Array<{ code: string; message: string }>;
};

export type HomeTrainingLoad = {
  available: boolean;
  impulseResponse: {
    formScore: number;
    acuteLoad: number;
    chronicLoad: number;
  };
  volume: { last7Days: { strideEstimatedLoad: number } };
};

export type HomeRecovery = {
  status: string;
  label: string;
  latestDate?: string;
  disclaimer?: string;
  factors?: Array<{
    metric: string;
    status: string;
    value?: number;
    note?: string;
  }>;
  recent: Array<{
    date: string;
    bodyBattery?: number;
    restingHeartRateBpm?: number;
    hrvMs?: number;
    sleepDurationSeconds?: number;
  }>;
};

export type HomeVo2 = {
  available: boolean;
  points: Array<{ date: string; vo2Max?: number }>;
};

export type HomeHrTrends = {
  restingHeartRate: Array<{ date: string; restingHeartRateBpm?: number }>;
};

export type HomePrescription = {
  workoutType: string;
  intensityClass: string;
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
  decisionGate: {
    allowed: boolean;
    blockedReason: string | null;
  };
  limitations: string[];
};

export type HomeWorkoutPreview = {
  name?: string;
  steps?: Array<{
    type: string;
    name?: string;
    durationSeconds?: number | null;
    distanceMeters?: number | null;
  }>;
  prescription?: HomePrescription;
} | null;

export type HomeDashboardData = {
  username: string;
  now: Date;
  loading: boolean;
  error: string | null;
  data: HomeOverview | null;
  sync: HomeSyncStatus | null;
  dq: HomeDataQuality | null;
  decision: HomeTrainingDecision | null;
  decisionError: string | null;
  weeklyGoalKm: number | null;
  weekDistanceMeters: number | null;
  weekSummaryAvailable: boolean;
  load: HomeTrainingLoad | null;
  recovery: HomeRecovery | null;
  vo2: HomeVo2 | null;
  hr: HomeHrTrends | null;
  prescription: HomePrescription | null;
  workoutPreview: HomeWorkoutPreview;
};
