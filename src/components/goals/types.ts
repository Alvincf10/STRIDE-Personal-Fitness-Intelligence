export type GoalType =
  | "1k"
  | "5k"
  | "10k"
  | "half_marathon"
  | "marathon"
  | "custom";

export type PlanWorkout = {
  date: string;
  weekday: number;
  type: string;
  title: string;
  distanceKm?: number;
  zone?: string;
};

export type PlanWeek = {
  index: number;
  phase: string;
  weekStart: string;
  weekEnd: string;
  targetVolumeKm: number;
  longRunKm: number;
  isCutback: boolean;
  workouts: PlanWorkout[];
};

export type RacePlan = {
  available: boolean;
  reason?: string;
  raceDate?: string;
  daysToRace: number | null;
  weeksToRace: number | null;
  currentWeeklyKm: number;
  longestRecentKm: number;
  peakWeeklyKm: number;
  peakLongRunKm: number;
  dataBasis: {
    sampleRuns: number;
    windowDays: number;
    dataSufficiency: string;
  };
  weeks: PlanWeek[];
  notes: string[];
  appliedAdjustment?: {
    id: string;
    summary: string;
    approvedAt: string | null;
    changesApplied: number;
  } | null;
};

export type GoalProgress = {
  goal: {
    _id: string;
    type: string;
    title: string;
    status: string;
    targetDistanceMeters?: number;
    targetTimeSeconds?: number;
    targetDate?: string;
  };
  progress: {
    estimateSeconds?: number;
    estimateRangeSeconds?: { low: number; high: number } | null;
    method?: string;
    confidence: string;
    note: string;
    bestDistanceMeters?: number;
    factors?: Array<{
      id: string;
      label: string;
      status: string;
      value: string;
    }>;
    evidence?: {
      comparableRuns: number;
      coverageRatio: number;
      volume28dKm: number;
      runDays28: number;
    };
    plan?: RacePlan | null;
  };
};

export const PRESET_METERS: Record<Exclude<GoalType, "custom">, number> = {
  "1k": 1000,
  "5k": 5000,
  "10k": 10000,
  half_marathon: 21097.5,
  marathon: 42195,
};

export type EditState = {
  title: string;
  type: GoalType;
  customKm: string;
  date: string;
  status: string;
};
