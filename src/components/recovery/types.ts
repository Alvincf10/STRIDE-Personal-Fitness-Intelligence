export type RecoveryOverview = {
  status: string;
  label: string;
  disclaimer: string;
  latestDate?: string;
  calculationVersion?: string;
  factors: Array<{
    metric: string;
    status: string;
    value?: number | string;
    note: string;
  }>;
  recent: Array<{
    date: string;
    restingHeartRateBpm?: number;
    hrvMs?: number;
    sleepDurationSeconds?: number;
    sleepScore?: number;
    bodyBattery?: number;
    stressLevel?: number;
  }>;
  baselines?: Array<{
    _id?: string;
    metric: string;
    value: number;
    unit: string;
    sampleCount: number;
    method?: string;
    generatedAt?: string;
  }>;
};

export type EnergyTimeline = {
  available: boolean;
  status: string;
  date: string;
  timezone: string;
  explanation: string;
  availableDates: string[];
  daily: {
    bodyBattery: number | null;
    bodyBatteryCharged: number | null;
    bodyBatteryDrained: number | null;
    stressLevel: number | null;
    steps: number | null;
  } | null;
  coverage: {
    bodyBatteryPoints: number;
    stressDaily: boolean;
    activityCount: number;
  } | null;
  tracks: {
    bodyBattery: Array<{ t: string; v: number | null; missing: boolean }>;
    stressDaily: { level: number; maxLevel: number | null; note: string } | null;
    sleep: { start: string; end: string; durationSeconds: number | null } | null;
    activities: Array<{
      id: string;
      name?: string;
      type: string;
      start: string;
      durationSeconds: number | null;
    }>;
  } | null;
};

export type Movement = {
  available: boolean;
  status: string;
  explanation: string;
  summary: {
    daysWithSteps: number;
    averageSteps: number | null;
    goalHitDays: number;
    totalFloors: number;
    totalIntensityMinutes: number;
  };
  daily: Array<{
    date: string;
    steps: number | null;
    stepsGoal: number | null;
    floorsAscended: number | null;
    goalMet: boolean | null;
  }>;
};
