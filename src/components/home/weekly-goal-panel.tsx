"use client";

import Link from "next/link";
import {
  resolveWeeklyGoalProgress,
  type WeeklyGoalInput,
} from "@/components/home/weekly-goal-progress";
import { Badge, Panel } from "@/components/shared/ui";

export function WeeklyGoalPanel({
  input,
  compact = false,
}: {
  input: WeeklyGoalInput;
  compact?: boolean;
}) {
  const view = resolveWeeklyGoalProgress(input);
  const barWidth =
    view.percent == null ? 0 : Math.min(100, Math.max(0, view.percent));

  return (
    <Panel>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="section-label">This week</p>
          <h2 className={compact ? "mt-1 text-lg font-bold" : "mt-1 text-lg font-bold"}>
            Weekly distance
          </h2>
        </div>
        <Link
          href="/performance"
          className="text-sm font-semibold text-[var(--accent)]"
        >
          Performance
        </Link>
      </div>

      {view.actualKm == null ? (
        <p className="text-sm text-[var(--muted)]">
          Weekly distance unavailable — open Performance after sync.
        </p>
      ) : view.hasGoal && view.goalKm != null ? (
        <>
          <p className="metric-figure text-2xl font-extrabold">
            {view.actualKm.toFixed(1)} km
            <span className="text-base font-semibold text-[var(--muted)]">
              {" "}
              / {view.goalKm.toFixed(1)} km
            </span>
          </p>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-raised)]"
            role="progressbar"
            aria-valuenow={barWidth}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Weekly distance goal progress"
          >
            <div
              className="h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${barWidth}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {view.met ? (
              <Badge tone="accent">Weekly goal met</Badge>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                {view.percent}% of weekly goal
                {view.remainingKm != null && view.remainingKm > 0
                  ? ` · ${view.remainingKm.toFixed(1)} km to go`
                  : null}
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="metric-figure text-2xl font-extrabold">
            {view.actualKm.toFixed(1)} km
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            No weekly target set — set one in Settings. Showing actual distance
            only.
          </p>
        </>
      )}

      <p className="mt-3 text-xs text-[var(--muted)]">{view.periodLabel}</p>
    </Panel>
  );
}
