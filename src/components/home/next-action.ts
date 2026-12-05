/**
 * Single primary next action for mobile Home (FR-MOB-003).
 * Uses existing API payloads only — no metric recalculation.
 */

export type NextActionInput = {
  decisionStatus?: string | null;
  featuresBlocked?: number;
  dqNextAction?: string | null;
  lastSuccessfulSyncAt?: string | null;
  latestActivityId?: string | null;
  latestActivityName?: string | null;
};

export type NextAction = {
  href: string;
  label: string;
  detail: string;
};

export function resolveHomeNextAction(input: NextActionInput): NextAction {
  const blocked = (input.featuresBlocked ?? 0) > 0;
  const insufficient = input.decisionStatus === "INSUFFICIENT_DATA";

  if (!input.lastSuccessfulSyncAt) {
    return {
      href: "/settings",
      label: "Sync Garmin",
      detail: "Connect and sync so Home can show a real recommendation.",
    };
  }

  if (insufficient || blocked) {
    return {
      href: "/data-quality",
      label: "Open Data Quality",
      detail:
        input.dqNextAction?.trim() ||
        "Fix blockers before treating today’s call as valid.",
    };
  }

  if (input.latestActivityId) {
    return {
      href: `/activities/${input.latestActivityId}`,
      label: "Review latest run",
      detail: input.latestActivityName?.trim() || "Open your most recent activity.",
    };
  }

  return {
    href: "/performance",
    label: "Open Performance",
    detail: "See form, load, and zone detail when you are ready.",
  };
}
