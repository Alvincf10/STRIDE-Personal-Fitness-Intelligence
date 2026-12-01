import { connectMongo } from "@/lib/database/mongoose";
import { metersToKm } from "@/lib/utils/units";
import { Activity } from "@/models";
import { getHrZoneIntelligence } from "@/modules/hr-zones/service";
import { getLatestBaselines } from "@/modules/personal-intelligence/baselines";
import { evaluateWeeklyVolume } from "@/modules/recommendations/rules";
import { VOLUME_REVIEW_THRESHOLD_PERCENT } from "@/modules/recommendations/volume-guards";
import { getRecoveryOverview } from "@/modules/recovery/service";
import {
  evaluateCoachRules,
  resolveCoachRecommendation,
  type CoachEvidence,
  type CoachRuleEvaluation,
} from "@/modules/running-coach/rules-registry";
import type { WorkoutType } from "@/modules/running-coach/types";
import { getTrainingLoad } from "@/modules/training-load/service";

export type { WorkoutType };

export type DailySuggestion = {
  ruleId: string;
  ruleVersion: string;
  priority: number;
  safety: boolean;
  workoutType: WorkoutType;
  title: string;
  description: string;
  suggestedDistanceKm?: { min: number; max: number };
  suggestedDurationMinutes?: { min: number; max: number };
  suggestedZone?: string;
  severity: "info" | "low" | "medium" | "high";
  dataSufficiency: "sufficient" | "insufficient";
  confidence: "high" | "medium" | "low";
  evidence: CoachEvidence[];
  supportingInsights: Array<{
    ruleId: string;
    ruleVersion: string;
    priority: number;
    title: string;
    description: string;
    workoutType: WorkoutType;
    severity: string;
  }>;
  ruleEvaluations: Array<{
    ruleId: string;
    status: CoachRuleEvaluation["status"];
    priority: number;
    reason: string;
  }>;
  generatedAt: string;
  expiresAt: string;
};

function weekWindow(reference: Date, weeksAgo: number) {
  const end = new Date(reference);
  end.setUTCDate(end.getUTCDate() - weeksAgo * 7);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 7);
  return { start, end };
}

async function distanceKm(start: Date, end: Date) {
  const activities = await Activity.find({
    activityType: "running",
    startedAt: { $gte: start, $lt: end },
  }).lean();
  const meters = activities.reduce(
    (sum, a) => sum + (a.distanceMeters ?? 0),
    0
  );
  return metersToKm(meters);
}

export async function getDailySuggestion(): Promise<DailySuggestion> {
  const { getTrainingDecision } = await import(
    "@/modules/training-decision/service"
  );
  const { getDailySuggestionFromDecision } = await import(
    "@/modules/training-decision/daily-suggestion-adapter"
  );
  const decision = await getTrainingDecision();
  const adapted = getDailySuggestionFromDecision(decision);

  // Prefer coach primary title/description when decision is ready.
  if (
    decision.status !== "INSUFFICIENT_DATA" &&
    decision.coachRuleId &&
    decision.triggeredRules[0]
  ) {
    return {
      ...adapted,
      ruleId: decision.coachRuleId,
      safety:
        decision.status === "BLOCKED" ||
        decision.triggeredRules.some((r) => r.safety),
    };
  }
  return adapted;
}

/** Legacy pure coach path kept for calendar / tests that need raw rule eval. */
export async function getDailySuggestionLegacy(): Promise<DailySuggestion> {
  await connectMongo();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 18 * 60 * 60 * 1000);

  const [recovery, baselines, currentKm, previousKm, recentRuns, load, zones] =
    await Promise.all([
      getRecoveryOverview(),
      getLatestBaselines(),
      distanceKm(weekWindow(now, 0).start, weekWindow(now, 0).end),
      distanceKm(weekWindow(now, 1).start, weekWindow(now, 1).end),
      Activity.find({ activityType: "running" })
        .sort({ startedAt: -1 })
        .limit(14)
        .lean(),
      getTrainingLoad({ days: 28 }),
      getHrZoneIntelligence({ days: 14 }),
    ]);

  const volume = evaluateWeeklyVolume(
    currentKm,
    previousKm,
    VOLUME_REVIEW_THRESHOLD_PERCENT
  );
  const weeklyBaseline = baselines.find((b) => b.metric === "weekly_distance");
  const ranToday = recentRuns.some(
    (r) =>
      new Date(r.startedAt).toISOString().slice(0, 10) ===
      now.toISOString().slice(0, 10)
  );
  const daysSinceLast = recentRuns[0]
    ? Math.floor(
        (now.getTime() - new Date(recentRuns[0].startedAt).getTime()) /
          86400000
      )
    : 99;
  const formScore = load.available ? load.impulseResponse.formScore : null;
  const formHistorySufficient =
    load.impulseResponse.historySufficiency?.form === "sufficient";
  const zone2Percent = zones.available ? zones.zone2?.percent ?? null : null;

  const evidence: CoachEvidence[] = [
    { metric: "recoveryStatus", value: recovery.status },
    { metric: "currentWeekKm", value: Number(currentKm.toFixed(2)), unit: "km" },
    { metric: "previousWeekKm", value: Number(previousKm.toFixed(2)), unit: "km" },
    { metric: "daysSinceLastRun", value: daysSinceLast, unit: "days" },
    { metric: "ranToday", value: ranToday ? "yes" : "no" },
  ];
  if (formScore != null) {
    evidence.push({ metric: "formScore", value: Number(formScore.toFixed(1)) });
  }
  if (zone2Percent != null) {
    evidence.push({
      metric: "zone2Percent14d",
      value: zone2Percent,
      unit: "%",
    });
  }
  if (weeklyBaseline) {
    evidence.push({
      metric: "weeklyDistanceBaselineKm",
      value: Number(weeklyBaseline.value.toFixed(2)),
      unit: "km",
    });
  }

  const evaluations = evaluateCoachRules({
    recoveryStatus: recovery.status,
    formScore,
    formHistorySufficient,
    zone2Percent,
    zone2EligibleCount: zones.eligibleActivityCount ?? 0,
    ranToday,
    daysSinceLast,
    recentRunCount: recentRuns.length,
    weekday: now.getUTCDay(),
    volumeRule: volume,
    weeklyBaselineKm: weeklyBaseline?.value ?? null,
    evidence,
  });

  const resolved = resolveCoachRecommendation(evaluations);
  const primary = resolved.primary;
  const output = primary.output!;

  return {
    ruleId: primary.ruleId,
    ruleVersion: primary.ruleVersion,
    priority: primary.priority,
    safety: primary.safety,
    workoutType: output.workoutType,
    title: output.title,
    description: output.description,
    suggestedDistanceKm: output.suggestedDistanceKm,
    suggestedDurationMinutes: output.suggestedDurationMinutes,
    suggestedZone: output.suggestedZone,
    severity: output.severity,
    dataSufficiency: output.dataSufficiency,
    confidence: output.confidence,
    evidence: output.evidence,
    supportingInsights: resolved.supporting.map((s) => ({
      ruleId: s.ruleId,
      ruleVersion: s.ruleVersion,
      priority: s.priority,
      title: s.output!.title,
      description: s.output!.description,
      workoutType: s.output!.workoutType,
      severity: s.output!.severity,
    })),
    ruleEvaluations: evaluations.map((e) => ({
      ruleId: e.ruleId,
      status: e.status,
      priority: e.priority,
      reason: e.reason,
    })),
    generatedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };
}
