/**
 * Weekly goal progress for Home (FR-001).
 * Goal SoT: UserSettings.weeklyDistanceGoalKm only.
 * Distance SoT: same rolling 7-day overview as Performance (`/api/v1/analytics/weekly`).
 */

export type WeeklyGoalInput = {
  /** From Settings; null/undefined/≤0 means no goal. */
  weeklyDistanceGoalKm?: number | null;
  /** Meters from analytics weekly overview; null when summary not loaded. */
  weekDistanceMeters?: number | null;
  /** False when weekly summary failed or has not arrived. */
  weekSummaryAvailable: boolean;
};

export type WeeklyGoalView = {
  hasGoal: boolean;
  goalKm: number | null;
  /** null → show Unavailable (do not coerce to 0). */
  actualKm: number | null;
  percent: number | null;
  remainingKm: number | null;
  met: boolean;
  periodLabel: string;
};

export const WEEKLY_GOAL_PERIOD_LABEL =
  "7 hari terakhir · rentang yang sama dengan Performa";

export function resolveWeeklyGoalProgress(
  input: WeeklyGoalInput
): WeeklyGoalView {
  const goalRaw = input.weeklyDistanceGoalKm;
  const hasGoal =
    typeof goalRaw === "number" && Number.isFinite(goalRaw) && goalRaw > 0;
  const goalKm = hasGoal ? goalRaw : null;

  const actualKm = input.weekSummaryAvailable
    ? input.weekDistanceMeters == null ||
      !Number.isFinite(input.weekDistanceMeters)
      ? 0
      : input.weekDistanceMeters / 1000
    : null;

  if (!hasGoal || goalKm == null) {
    return {
      hasGoal: false,
      goalKm: null,
      actualKm,
      percent: null,
      remainingKm: null,
      met: false,
      periodLabel: WEEKLY_GOAL_PERIOD_LABEL,
    };
  }

  if (actualKm == null) {
    return {
      hasGoal: true,
      goalKm,
      actualKm: null,
      percent: null,
      remainingKm: null,
      met: false,
      periodLabel: WEEKLY_GOAL_PERIOD_LABEL,
    };
  }

  const percent = Math.round((actualKm / goalKm) * 100);
  const remainingKm = Math.max(0, goalKm - actualKm);
  const met = actualKm >= goalKm;

  return {
    hasGoal: true,
    goalKm,
    actualKm,
    percent,
    remainingKm,
    met,
    periodLabel: WEEKLY_GOAL_PERIOD_LABEL,
  };
}
