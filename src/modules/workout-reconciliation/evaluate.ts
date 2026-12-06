import type {
  ActivityCandidate,
  EvaluationResult,
  MetricCompare,
  PlannedSession,
  PlannedVsActual,
} from "./types";

function compareMetric(
  planned: number | null | undefined,
  actual: number | null | undefined,
  unit: string,
  toleranceFraction: number
): MetricCompare {
  const p = planned ?? null;
  const a = actual ?? null;
  if (p == null || a == null) {
    return {
      planned: p,
      actual: a,
      unit,
      delta: null,
      withinTarget: null,
    };
  }
  const delta = a - p;
  const within = Math.abs(delta) / (p === 0 ? 1 : p) <= toleranceFraction;
  return {
    planned: p,
    actual: a,
    unit,
    delta: Number(delta.toFixed(2)),
    withinTarget: within,
  };
}

export function buildPlannedVsActual(
  session: PlannedSession,
  activity: ActivityCandidate
): PlannedVsActual {
  const pacePlanned =
    session.plannedPaceMinSecPerKm != null &&
    session.plannedPaceMaxSecPerKm != null
      ? (session.plannedPaceMinSecPerKm + session.plannedPaceMaxSecPerKm) / 2
      : null;

  const hrPlanned =
    session.plannedHrMin != null && session.plannedHrMax != null
      ? (session.plannedHrMin + session.plannedHrMax) / 2
      : null;

  return {
    distance: compareMetric(
      session.plannedDistanceMeters,
      activity.distanceMeters,
      "meters",
      0.12
    ),
    duration: compareMetric(
      session.plannedDurationSeconds,
      activity.durationSeconds,
      "seconds",
      0.15
    ),
    pace: compareMetric(
      pacePlanned,
      activity.averagePaceSecPerKm,
      "sec_per_km",
      0.08
    ),
    heartRate: compareMetric(
      hrPlanned,
      activity.averageHeartRateBpm,
      "bpm",
      0.08
    ),
    intervals: {
      planned: null,
      actual: null,
      unit: "reps",
      delta: null,
      withinTarget: null,
    },
  };
}

export function evaluateCompletion(
  session: PlannedSession,
  activity: ActivityCandidate | null,
  plannedVsActual: PlannedVsActual | null
): EvaluationResult {
  if (!activity || !plannedVsActual) {
    return {
      status: "not_completed",
      reasons: ["No matched activity."],
      insight: null,
      completionStatus: "missed",
    };
  }

  if (activity.activityType !== "running") {
    return {
      status: "insufficient_evidence",
      reasons: ["Matched activity is not a run."],
      insight: null,
      completionStatus: "matched",
    };
  }

  const checks = [
    plannedVsActual.distance,
    plannedVsActual.duration,
    plannedVsActual.pace,
  ].filter((c) => c.withinTarget !== null);

  if (!checks.length) {
    return {
      status: "insufficient_evidence",
      reasons: [
        "Activity linked, but planned targets were too thin to evaluate deviation.",
      ],
      insight: `Logged ${activity.distanceMeters != null ? `${(activity.distanceMeters / 1000).toFixed(1)} km` : "a run"} on ${session.sessionDate}.`,
      completionStatus: "matched",
    };
  }

  const within = checks.filter((c) => c.withinTarget).length;
  const known = checks.length;
  const distanceRatio =
    session.plannedDistanceMeters && activity.distanceMeters
      ? activity.distanceMeters / session.plannedDistanceMeters
      : null;

  if (distanceRatio != null && distanceRatio < 0.5) {
    return {
      status: "partial_completion",
      reasons: ["Actual distance under 50% of planned."],
      insight: `Session partially done: ${(activity.distanceMeters! / 1000).toFixed(1)} km of planned ${(session.plannedDistanceMeters! / 1000).toFixed(1)} km.`,
      completionStatus: "partial",
    };
  }

  if (within === known) {
    return {
      status: "completed_as_planned",
      reasons: ["Distance, duration, and pace within tolerance."],
      insight: `Workout completed as planned on ${session.sessionDate}.`,
      completionStatus: "completed",
    };
  }

  if (within / known >= 0.5 || (distanceRatio != null && distanceRatio >= 0.75)) {
    const off = checks
      .filter((c) => !c.withinTarget)
      .map((c) => c.unit)
      .join(", ");
    return {
      status: "completed_with_deviation",
      reasons: [`Deviation outside tolerance on: ${off || "metrics"}.`],
      insight: `Session completed with deviation (${within}/${known} metrics inside target).`,
      completionStatus: "completed",
    };
  }

  return {
    status: "partial_completion",
    reasons: ["Multiple metrics outside planned targets."],
    insight: `Session only partially aligned with the plan on ${session.sessionDate}.`,
    completionStatus: "partial",
  };
}
