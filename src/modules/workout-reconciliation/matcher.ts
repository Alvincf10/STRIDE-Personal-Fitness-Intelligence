import type {
  ActivityCandidate,
  MatchScore,
  MatchingMethod,
  PlannedSession,
} from "./types";

const AUTO_COMPLETE_THRESHOLD = 0.72;
const NEEDS_REVIEW_THRESHOLD = 0.45;

export { AUTO_COMPLETE_THRESHOLD, NEEDS_REVIEW_THRESHOLD };

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function relativeDelta(planned: number, actual: number): number {
  if (planned <= 0) return 1;
  return Math.abs(actual - planned) / planned;
}

/**
 * Score how well an activity matches a planned session.
 * Never completes on date alone — distance/duration/type/pace raise confidence.
 */
export function scoreActivityMatch(
  session: PlannedSession,
  activity: ActivityCandidate
): MatchScore {
  const reasons: string[] = [];
  let confidence = 0;
  let method: MatchingMethod = "date_type_target";

  if (
    session.externalWorkoutId &&
    activity.rawExternalWorkoutId &&
    session.externalWorkoutId === activity.rawExternalWorkoutId
  ) {
    return {
      activityId: activity.id,
      confidence: 0.98,
      method: "garmin_workout_ref",
      reasons: ["Exact Garmin workout reference."],
    };
  }

  if (activity.activityType !== "running") {
    return {
      activityId: activity.id,
      confidence: 0,
      method: "none",
      reasons: ["Activity type is not running."],
    };
  }

  const activityDate = dayKey(activity.startedAt);
  if (activityDate !== session.sessionDate) {
    return {
      activityId: activity.id,
      confidence: 0,
      method: "none",
      reasons: ["Activity date does not match session date."],
    };
  }

  // Same-day running is a weak base signal only
  confidence += 0.25;
  reasons.push("Same calendar date.");

  const plannedType = session.plannedType.toLowerCase();
  if (plannedType === "rest") {
    return {
      activityId: activity.id,
      confidence: 0.2,
      method: "date_type_target",
      reasons: ["Run logged on a planned rest day."],
    };
  }

  // Distance vs planned target
  if (
    session.plannedDistanceMeters != null &&
    session.plannedDistanceMeters > 0 &&
    typeof activity.distanceMeters === "number"
  ) {
    const d = relativeDelta(
      session.plannedDistanceMeters,
      activity.distanceMeters
    );
    if (d <= 0.12) {
      confidence += 0.35;
      reasons.push("Distance within 12% of planned.");
    } else if (d <= 0.25) {
      confidence += 0.22;
      reasons.push("Distance within 25% of planned.");
    } else if (d <= 0.4) {
      confidence += 0.1;
      reasons.push("Distance loosely related to planned.");
    } else {
      reasons.push("Distance far from planned target.");
    }
  } else if (typeof activity.distanceMeters === "number") {
    confidence += 0.08;
    reasons.push("Activity has distance; planned distance unknown.");
  }

  // Duration
  if (
    session.plannedDurationSeconds != null &&
    session.plannedDurationSeconds > 0 &&
    typeof activity.durationSeconds === "number"
  ) {
    const d = relativeDelta(
      session.plannedDurationSeconds,
      activity.durationSeconds
    );
    if (d <= 0.15) {
      confidence += 0.2;
      reasons.push("Duration within 15% of planned.");
    } else if (d <= 0.3) {
      confidence += 0.1;
      reasons.push("Duration within 30% of planned.");
    }
  }

  // Pace band
  if (
    session.plannedPaceMinSecPerKm != null &&
    session.plannedPaceMaxSecPerKm != null &&
    typeof activity.averagePaceSecPerKm === "number"
  ) {
    const pace = activity.averagePaceSecPerKm;
    if (
      pace >= session.plannedPaceMinSecPerKm &&
      pace <= session.plannedPaceMaxSecPerKm
    ) {
      confidence += 0.18;
      reasons.push("Average pace inside planned band.");
      method = "execution_metadata";
    } else {
      const mid =
        (session.plannedPaceMinSecPerKm + session.plannedPaceMaxSecPerKm) / 2;
      if (relativeDelta(mid, pace) <= 0.12) {
        confidence += 0.08;
        reasons.push("Average pace near planned band.");
      }
    }
  }

  // Name hint (weak)
  if (
    activity.activityName &&
    session.plannedTitle &&
    activity.activityName.toLowerCase().includes(
      session.plannedTitle.toLowerCase().split(" ")[0] ?? ""
    )
  ) {
    confidence += 0.04;
    reasons.push("Activity name resembles planned title.");
  }

  confidence = Math.min(0.95, Number(confidence.toFixed(3)));

  return {
    activityId: activity.id,
    confidence,
    method,
    reasons,
  };
}

export function rankCandidates(
  session: PlannedSession,
  activities: ActivityCandidate[]
): MatchScore[] {
  return activities
    .map((a) => scoreActivityMatch(session, a))
    .filter((s) => s.confidence > 0)
    .sort((a, b) => b.confidence - a.confidence);
}

export function decideMatchStatus(
  ranked: MatchScore[]
): {
  status: "matched" | "needs_review" | "missed" | "unmatched";
  best: MatchScore | null;
  candidates: MatchScore[];
} {
  if (!ranked.length) {
    return { status: "missed", best: null, candidates: [] };
  }

  const best = ranked[0];
  const second = ranked[1];
  const ambiguous =
    second &&
    best.confidence >= NEEDS_REVIEW_THRESHOLD &&
    best.confidence - second.confidence < 0.12;

  if (ambiguous || (best.confidence >= NEEDS_REVIEW_THRESHOLD &&
    best.confidence < AUTO_COMPLETE_THRESHOLD)) {
    return {
      status: "needs_review",
      best,
      candidates: ranked.slice(0, 5),
    };
  }

  if (best.confidence >= AUTO_COMPLETE_THRESHOLD) {
    return { status: "matched", best, candidates: ranked.slice(0, 5) };
  }

  if (best.confidence > 0) {
    return {
      status: "needs_review",
      best,
      candidates: ranked.slice(0, 5),
    };
  }

  return { status: "unmatched", best: null, candidates: [] };
}
