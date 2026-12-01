import type { CanonicalReadinessStatus } from "@/modules/data-quality/status";

/**
 * Actionable next steps for blocked/partial features (FR-068).
 * Observational only — never coaching advice (FR-070).
 */
export function actionForReadiness(input: {
  featureId: string;
  status: CanonicalReadinessStatus | string;
  missingMetrics: string[];
}): string | null {
  if (input.status === "ready") return null;

  if (input.status === "stale") {
    return "Sync activities and health again so STRIDE uses fresh Garmin data.";
  }

  if (input.status === "unavailable" || input.status === "not_synced") {
    if (input.featureId.startsWith("daily") || input.featureId === "recovery" || input.featureId === "energy_timeline" || input.featureId === "daily_movement") {
      return "Run health sync from Settings, then reopen Data Quality.";
    }
    return "Run activity sync from Settings (and enrich/FIT parse if samples are missing).";
  }

  if (input.missingMetrics.some((m) => m.includes("hr_samples"))) {
    return "Enrich recent runs or parse stored FIT files so HR/pace samples exist.";
  }
  if (input.missingMetrics.some((m) => m.includes("hr_zone"))) {
    return "Sync runs that include Garmin hrTimeInZone_* summaries.";
  }
  if (input.missingMetrics.some((m) => m.startsWith("daily."))) {
    return "Sync health data; some wellness fields may stay empty on this Garmin Personal API path.";
  }
  if (input.status === "partial" || input.status === "limited" || input.status === "insufficient") {
    return "Keep syncing; coverage is thin until more valid days/runs land in STRIDE.";
  }
  if (input.status === "invalid") {
    return "Check the latest sync error on this page, then retry sync.";
  }
  return "Review missing metrics below, then sync the matching Garmin data.";
}
