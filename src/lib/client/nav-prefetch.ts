import { prefetchApi } from "@/lib/client/api";

/** API paths to warm when the user intends to open a route. */
export const ROUTE_API_PREFETCH: Record<string, readonly string[]> = {
  "/home": [
    "/api/auth/me",
    "/api/v1/analytics/overview",
    "/api/v1/analytics/weekly",
    "/api/v1/settings",
    "/api/v1/sync/status",
    "/api/v1/training-decision/today",
    "/api/v1/workouts/prescription?type=today",
    "/api/v1/performance/training-load?days=28",
    "/api/v1/recovery/overview",
    "/api/v1/analytics/vo2max",
    "/api/v1/analytics/heart-rate",
    "/api/v1/data-quality/overview",
  ],
  "/coach": [
    "/api/v1/coach/calendar?days=14",
    "/api/v1/training-decision/today",
    "/api/v1/training-decision/history?limit=20",
  ],
  "/activities": ["/api/v1/activities?type=running&limit=50"],
  "/performance": [
    "/api/v1/analytics/weekly",
    "/api/v1/analytics/monthly",
    "/api/v1/analytics/pace",
    "/api/v1/analytics/vo2max",
    "/api/v1/running-dna",
    "/api/v1/baseline",
    "/api/v1/baseline/history?limit=30",
    "/api/v1/performance/hr-zones?days=28",
    "/api/v1/performance/aerobic-efficiency?days=28",
    "/api/v1/performance/training-load?days=42",
    "/api/v1/performance/decoupling?days=28",
    "/api/v1/multi-sport/overview?days=90",
  ],
  "/recovery": [
    "/api/v1/recovery/overview",
    "/api/v1/recovery/energy-timeline",
    "/api/v1/movement/overview?days=28",
  ],
  "/journey": [
    "/api/v1/journey/overview",
    "/api/v1/journey/wrapped",
    "/api/v1/journey/wrapped/annual",
  ],
  "/data-quality": ["/api/v1/data-quality/overview"],
  "/goals-races": ["/api/v1/goals/progress"],
  "/weekly-review": ["/api/v1/ai/reports/weekly"],
  "/ai-coach": [
    "/api/v1/ai/conversations",
    "/api/v1/ai/plan/proposals",
    "/api/v1/goals",
  ],
  "/settings": [
    "/api/v1/settings",
    "/api/v1/settings/hr-zones",
    "/api/v1/garmin/status",
    "/api/v1/sync/status",
  ],
};

export function prefetchRouteApis(href: string) {
  const paths = ROUTE_API_PREFETCH[href];
  if (paths?.length) prefetchApi(paths);
}
