/**
 * Canonical feature readiness vocabulary (PRD FR-006).
 * Legacy statuses remain as an internal computation vocabulary.
 */

export type CanonicalReadinessStatus =
  | "ready"
  | "partial"
  | "insufficient"
  | "unavailable"
  | "stale"
  | "invalid";

export type LegacyReadinessStatus =
  | "ready"
  | "limited"
  | "insufficient_data"
  | "not_supported"
  | "not_synced"
  | "error";

/** Hours after last successful sync before a ready/partial feature becomes stale. */
export const STALE_AFTER_HOURS = 48;

export function toCanonicalReadinessStatus(
  legacy: LegacyReadinessStatus,
  options?: { stale?: boolean }
): CanonicalReadinessStatus {
  if (options?.stale && (legacy === "ready" || legacy === "limited")) {
    return "stale";
  }
  switch (legacy) {
    case "ready":
      return "ready";
    case "limited":
      return "partial";
    case "insufficient_data":
      return "insufficient";
    case "not_synced":
    case "not_supported":
      return "unavailable";
    case "error":
      return "invalid";
    default: {
      const _exhaustive: never = legacy;
      return _exhaustive;
    }
  }
}

export function isBlockedStatus(status: CanonicalReadinessStatus): boolean {
  return (
    status === "insufficient" ||
    status === "unavailable" ||
    status === "invalid"
  );
}

export function isUsableStatus(status: CanonicalReadinessStatus): boolean {
  return status === "ready" || status === "partial" || status === "stale";
}

export function syncIsStale(
  lastSuccessfulAt: string | null | undefined,
  now = new Date(),
  staleAfterHours = STALE_AFTER_HOURS
): boolean {
  if (!lastSuccessfulAt) return false;
  const ageMs = now.getTime() - new Date(lastSuccessfulAt).getTime();
  return ageMs > staleAfterHours * 3600_000;
}
