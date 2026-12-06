/**
 * Single primary next action for Home.
 * Uses existing API payloads only — no metric recalculation / second engine.
 * Today's Training already owns the Coach CTA; this picks the next priority.
 */

export type NextActionKind =
  | "sync_garmin"
  | "data_quality"
  | "review_latest"
  | "performance";

export type NextActionInput = {
  decisionStatus?: string | null;
  featuresBlocked?: number;
  dqNextAction?: string | null;
  lastSuccessfulSyncAt?: string | null;
  latestActivityId?: string | null;
  latestActivityName?: string | null;
};

export type NextAction = {
  kind: NextActionKind;
  href: string;
  /** Optional detail override from Data Quality readiness. */
  detailOverride?: string | null;
  activityName?: string | null;
};

export function resolveHomeNextAction(input: NextActionInput): NextAction {
  const blocked = (input.featuresBlocked ?? 0) > 0;
  const insufficient = input.decisionStatus === "INSUFFICIENT_DATA";

  if (!input.lastSuccessfulSyncAt) {
    return { kind: "sync_garmin", href: "/settings" };
  }

  if (insufficient || blocked) {
    return {
      kind: "data_quality",
      href: "/data-quality",
      detailOverride: input.dqNextAction?.trim() || null,
    };
  }

  if (input.latestActivityId) {
    return {
      kind: "review_latest",
      href: `/activities/${input.latestActivityId}`,
      activityName: input.latestActivityName,
    };
  }

  return { kind: "performance", href: "/performance" };
}
