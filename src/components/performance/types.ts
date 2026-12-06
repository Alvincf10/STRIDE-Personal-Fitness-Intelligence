export type PerfOverview = {
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  activityCount: number;
  averagePaceSecPerKm?: number;
};

export type PacePoint = {
  id: string;
  startedAt: string;
  averagePaceSecPerKm?: number;
  distanceMeters?: number;
};

export type Vo2 = {
  available: boolean;
  points: Array<{ date: string; vo2Max?: number }>;
};

export type Dna = {
  available?: boolean;
  status?: string;
  calculationVersion: string;
  windowDays: number;
  methodology: string;
  stabilityNote?: string;
  explanation?: string;
  coverage?: {
    runCount: number;
    uniqueDays: number;
    minimumRuns: number;
    minimumDays: number;
  };
  dimensions: Array<{
    dimension: string;
    score: number;
    evidence: string;
  }>;
};

export type Baseline = {
  _id: string;
  metric: string;
  value: number;
  unit: string;
  sampleCount: number;
  method: string;
  generatedAt: string;
  calculationVersion: string;
};

export type HrZones = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  limitations: string[];
  windowDays: number;
  eligibleActivityCount: number;
  ineligibleActivityCount: number;
  explanation: string;
  zone2: { seconds: number; percent: number; eligibleActivityCount: number } | null;
  distribution: {
    seconds: { z1: number; z2: number; z3: number; z4: number; z5: number };
    percents: { z1: number; z2: number; z3: number; z4: number; z5: number };
    totalSeconds: number;
  } | null;
};

export type AerobicEfficiency = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  limitations: string[];
  windowDays: number;
  qualifyingActivityCount: number;
  explanation: string;
  comparisons: Array<{
    band: string;
    paceDeltaSecPerKm: number | null;
    note: string;
    current: { sampleCount: number; medianPaceSecPerKm: number | null };
  }>;
};

export type TrainingLoad = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  label: string;
  limitations: string[];
  windowDays: number;
  explanation: string;
  volume: {
    last7Days: {
      durationSeconds: number;
      distanceMeters: number;
      strideEstimatedLoad: number;
    };
    last28Days: {
      durationSeconds: number;
      distanceMeters: number;
      strideEstimatedLoad: number;
    };
    previous7Days: { strideEstimatedLoad: number };
  };
  impulseResponse: {
    acuteLoad: number;
    chronicLoad: number;
    formScore: number;
    acuteChronicRatio: number | null;
    note: string;
    historySufficiency?: {
      daysWithLoad: number;
      acute: string;
      chronic: string;
      form: string;
      explanation: string;
    };
  };
  thresholds?: {
    atlTauDays: number;
    ctlTauDays: number;
    minDaysWithLoadForAtl?: number;
    minDaysWithLoadForCtl?: number;
    minDaysWithLoadForForm?: number;
  };
  historicalRange: {
    current7DayPercentile: number | null;
    min7: number | null;
    max7: number | null;
    median7: number | null;
  };
  rapidChange: {
    triggered: boolean;
    direction: string;
    changeFraction: number | null;
    explanation: string;
    recent7DayLoad: number;
    previous7DayLoad: number;
  };
  coverage: {
    withStrideLoad: number;
    withoutStrideLoad: number;
    withGarminTeOrLoad: number;
  };
  daily: Array<{
    date: string;
    activityCount: number;
    durationSeconds: number;
    distanceMeters: number;
    strideEstimatedLoad: number | null;
    acuteLoad: number;
    chronicLoad: number;
    formScore: number;
    garminAerobicTeMax: number | null;
  }>;
  recentActivities: Array<{
    id: string;
    activityName?: string;
    startedAt: string;
    strideEstimatedLoad: number | null;
    missingHrReason: string | null;
    garmin: {
      aerobicTrainingEffect: number | null;
      anaerobicTrainingEffect: number | null;
      trainingEffectLabel: string | null;
      garminTrainingLoad: number | null;
    };
  }>;
};

export type Decoupling = {
  available: boolean;
  status: string;
  calculationVersion: string;
  method: string;
  sourceLabel: string;
  limitations: string[];
  windowDays: number;
  explanation: string;
  eligibleCount: number;
  ineligibleCount: number;
  sessions: Array<{
    activityId: string;
    activityName?: string;
    startedAt: string;
    eligible: boolean;
    ineligibleReason: string | null;
    decouplingPercent: number | null;
    firstHalf: { meanHr: number | null; meanPaceSecPerKm: number | null };
    secondHalf: { meanHr: number | null; meanPaceSecPerKm: number | null };
    sampleCoverage: { pairedSamples: number; usedSamples: number };
  }>;
};

export type MultiSport = {
  available: boolean;
  status: string;
  explanation: string;
  sports: Array<{
    activityType: string;
    count: number;
    totalDurationSeconds: number;
    totalDistanceMeters: number;
  }>;
};
