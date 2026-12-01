import type { DailySuggestion } from "@/modules/running-coach/daily-suggestion";
import type { WorkoutType } from "@/modules/running-coach/types";
import type { TrainingDecision, TrainingRecommendation } from "./types";

function toWorkoutType(rec: TrainingRecommendation): WorkoutType {
  switch (rec) {
    case "REST":
      return "rest";
    case "RECOVERY":
      return "recovery";
    case "EASY_RUN":
      return "easy";
    case "LONG_RUN":
      return "long_run";
    case "TEMPO":
      return "tempo";
    case "INTERVAL":
      return "interval";
    case "CROSS_TRAIN":
      return "easy";
    case "NO_RECOMMENDATION":
      return "rest";
  }
}

export function getDailySuggestionFromDecision(
  decision: TrainingDecision
): DailySuggestion {
  const now = new Date(decision.generatedAt);
  const expiresAt = new Date(now.getTime() + 18 * 60 * 60 * 1000);
  const primaryRule = decision.triggeredRules[0];
  const workoutType = toWorkoutType(decision.recommendation);

  return {
    ruleId: decision.coachRuleId ?? primaryRule?.ruleId ?? "DECISION-ENGINE",
    ruleVersion: decision.ruleVersion,
    priority: primaryRule?.priority ?? 0,
    safety:
      decision.status === "BLOCKED" ||
      decision.triggeredRules.some((r) => r.safety),
    workoutType,
    title: decision.title ?? decision.summary,
    description:
      decision.description ??
      decision.reasons.map((r) => r.message).join(" "),
    suggestedDistanceKm: decision.suggestedDistanceKm,
    suggestedDurationMinutes: decision.suggestedDurationMinutes,
    suggestedZone: decision.suggestedZone,
    severity:
      decision.status === "BLOCKED" || decision.status === "INSUFFICIENT_DATA"
        ? "medium"
        : "info",
    dataSufficiency:
      decision.dataSufficiency.status === "SUFFICIENT"
        ? "sufficient"
        : "insufficient",
    confidence:
      decision.dataSufficiency.status === "SUFFICIENT" ? "medium" : "low",
    evidence: decision.evidence.map((e) => ({
      metric: e.metricKey,
      value:
        typeof e.value === "boolean"
          ? e.value
            ? "yes"
            : "no"
          : (e.value ?? "n/a"),
      unit: e.unit,
    })),
    supportingInsights: [
      ...decision.conflicts.map((c) => ({
        ruleId: c.code,
        ruleVersion: decision.ruleVersion,
        priority: 0,
        title: c.code,
        description: c.message,
        workoutType,
        severity: "medium",
      })),
      ...decision.reasons
        .filter((r) => r.severity !== "INFO")
        .slice(0, 2)
        .map((r) => ({
          ruleId: r.code,
          ruleVersion: decision.ruleVersion,
          priority: 0,
          title: r.code,
          description: r.message,
          workoutType,
          severity: r.severity === "BLOCKING" ? "high" : "medium",
        })),
    ],
    ruleEvaluations: decision.triggeredRules.map((t) => ({
      ruleId: t.ruleId,
      status: "triggered" as const,
      priority: t.priority,
      reason: t.safety ? "safety" : "triggered",
    })),
    generatedAt: decision.generatedAt,
    expiresAt: expiresAt.toISOString(),
  };
}
