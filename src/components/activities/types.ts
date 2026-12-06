export type ActivityListItem = {
  _id: string;
  activityName?: string;
  activityType?: string;
  startedAt: string;
  timezone?: string;
  distanceMeters?: number;
  durationSeconds?: number;
  averagePaceSecPerKm?: number;
  bestPaceSecPerKm?: number;
  averageHeartRateBpm?: number;
  maxHeartRateBpm?: number;
  averageCadenceSpm?: number;
  elevationGainMeters?: number;
  calories?: number;
  rawPayload?: Record<string, unknown> | null;
};

export type ActivitiesPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type ActivitiesListResponse = {
  items: ActivityListItem[];
  pagination: ActivitiesPagination;
};

export type ActivitiesSummary = {
  from: string;
  to: string;
  activityCount: number;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  averagePaceSecPerKm?: number;
  averageHeartRateBpm?: number;
  maxHeartRateBpm?: number;
};

export type SyncStatus = {
  lastSuccessfulSyncAt: string | null;
};

export type ActivitySample = {
  timestamp: string;
  heartRateBpm?: number;
  paceSecPerKm?: number;
  cadenceSpm?: number;
  altitudeMeters?: number;
};

export type ActivityLap = {
  lapNumber: number;
  distanceMeters?: number;
  durationSeconds?: number;
  averagePaceSecPerKm?: number;
  averageHeartRateBpm?: number;
  splitType?: string;
};

export type ActivityDetailResponse = {
  activity: {
    activityName?: string;
    activityType?: string;
    startedAt: string;
    timezone?: string;
    source?: string;
    distanceMeters?: number;
    durationSeconds?: number;
    averagePaceSecPerKm?: number;
    bestPaceSecPerKm?: number;
    averageHeartRateBpm?: number;
    maxHeartRateBpm?: number;
    averageCadenceSpm?: number;
    elevationGainMeters?: number;
    calories?: number;
    rawPayload?: Record<string, unknown> | null;
  };
  detail: {
    laps?: ActivityLap[];
    samples?: ActivitySample[];
    routePoints?: Array<{ lat: number; lon: number }>;
    routeSource?: string;
  } | null;
  evaluation?: {
    sourceLabel: string;
    summary: Record<string, number | string | null>;
    zones: {
      seconds: Record<string, number>;
      percents: Record<string, number>;
      totalSeconds: number;
    } | null;
    garminTrainingEffect: {
      aerobicTrainingEffect: number | null;
      anaerobicTrainingEffect: number | null;
      trainingEffectLabel: string | null;
      garminTrainingLoad: number | null;
    };
    dynamics: Record<string, number | null>;
    sampleStatus: { available: boolean; explanation: string };
  };
};

export type SummaryPeriod = "7" | "30" | "90" | "365" | "all";

export type ActivitySort =
  | "date_desc"
  | "date_asc"
  | "distance_desc"
  | "distance_asc"
  | "pace_asc";

/** Extract Garmin location name when present — never invent. */
export function extractActivityLocation(
  rawPayload?: Record<string, unknown> | null
): string | null {
  if (!rawPayload) return null;
  for (const value of [rawPayload.locationName, rawPayload.location]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function periodRange(period: SummaryPeriod): { from: string; to: string } {
  const to = new Date();
  const toIso = to.toISOString().slice(0, 10);
  if (period === "all") {
    return { from: "2000-01-01", to: toIso };
  }
  const days = Number(period);
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - days);
  return { from: from.toISOString().slice(0, 10), to: toIso };
}
