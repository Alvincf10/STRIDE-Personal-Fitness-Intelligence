import type { CoachRuleEvaluation } from "@/modules/running-coach/rules-registry";
import type { WorkoutType } from "@/modules/running-coach/types";
import { DECISION_RULE_VERSION } from "./thresholds";
import type {
  DecisionEvidence,
  DecisionReason,
  DecisionStatus,
  PlanDayHint,
  TrainingDecision,
  TrainingRecommendation,
} from "./types";

const INTENSITY_RANK: Record<TrainingRecommendation, number> = {
  NO_RECOMMENDATION: 0,
  REST: 1,
  RECOVERY: 2,
  CROSS_TRAIN: 3,
  EASY_RUN: 4,
  LONG_RUN: 5,
  TEMPO: 6,
  INTERVAL: 7,
};

export function mapWorkoutToRecommendation(
  workout: string | null | undefined
): TrainingRecommendation | null {
  if (!workout) return null;
  const key = workout.toLowerCase().replace(/\s+/g, "_");
  switch (key) {
    case "rest":
      return "REST";
    case "recovery":
      return "RECOVERY";
    case "easy":
    case "easy_run":
      return "EASY_RUN";
    case "long_run":
    case "long":
      return "LONG_RUN";
    case "tempo":
      return "TEMPO";
    case "interval":
    case "intervals":
      return "INTERVAL";
    case "cross_train":
    case "cross-train":
      return "CROSS_TRAIN";
    case "race":
      return "TEMPO";
    default:
      return null;
  }
}

export function recommendationLabel(rec: TrainingRecommendation): string {
  switch (rec) {
    case "REST":
      return "Rest";
    case "EASY_RUN":
      return "Easy run";
    case "LONG_RUN":
      return "Long run";
    case "TEMPO":
      return "Tempo";
    case "INTERVAL":
      return "Intervals";
    case "CROSS_TRAIN":
      return "Cross-train";
    case "RECOVERY":
      return "Recovery";
    case "NO_RECOMMENDATION":
      return "No recommendation";
  }
}

function intensityBlockedSet(): TrainingRecommendation[] {
  return ["TEMPO", "INTERVAL", "LONG_RUN"];
}

function alternativesFor(
  primary: TrainingRecommendation,
  blocked: Set<TrainingRecommendation>
): TrainingRecommendation[] {
  const pool: TrainingRecommendation[] = [
    "REST",
    "RECOVERY",
    "EASY_RUN",
    "LONG_RUN",
    "TEMPO",
    "CROSS_TRAIN",
  ];
  return pool.filter(
    (r) =>
      r !== primary &&
      r !== "NO_RECOMMENDATION" &&
      !blocked.has(r) &&
      INTENSITY_RANK[r] <= INTENSITY_RANK[primary] + 1 &&
      INTENSITY_RANK[r] >= Math.max(1, INTENSITY_RANK[primary] - 2)
  );
}

export type ResolveDecisionInput = {
  decisionDate: string;
  calculationVersion: string;
  coachPrimary: CoachRuleEvaluation;
  coachEvaluations: CoachRuleEvaluation[];
  planWorkout: PlanDayHint;
  dq: {
    coachFeatureStatus: string;
    blockingLabels: string[];
    missingInputs: string[];
    dataSufficiency: "SUFFICIENT" | "PARTIAL" | "INSUFFICIENT";
  };
  evidence: DecisionEvidence[];
  userId?: string;
};

/**
 * Pure conflict resolution: safety > data quality > recovery/load (via coach
 * priority) > plan > preferences (FR conflict order).
 */
export function resolveTrainingDecision(
  input: ResolveDecisionInput
): TrainingDecision {
  const generatedAt = new Date().toISOString();
  const reasons: DecisionReason[] = [];
  const conflicts: TrainingDecision["conflicts"] = [];
  const blocked = new Set<TrainingRecommendation>();

  const triggered = input.coachEvaluations
    .filter((e) => e.status === "triggered" && e.output)
    .sort((a, b) => b.priority - a.priority);

  const safetyTriggered = triggered.filter((t) => t.safety);

  // 1) Data sufficiency gate
  if (input.dq.dataSufficiency === "INSUFFICIENT") {
    reasons.push({
      code: "DQ_INSUFFICIENT",
      message:
        input.dq.blockingLabels[0] ??
        "Not enough valid data for a responsible training recommendation.",
      severity: "BLOCKING",
    });
    for (const label of input.dq.blockingLabels.slice(0, 3)) {
      reasons.push({
        code: "DQ_BLOCKER",
        message: label,
        severity: "WARNING",
      });
    }
    return {
      userId: input.userId ?? "owner",
      decisionDate: input.decisionDate,
      recommendation: "NO_RECOMMENDATION",
      status: "INSUFFICIENT_DATA",
      summary:
        "No training recommendation — data quality is insufficient for a responsible call.",
      title: "No recommendation",
      description:
        "Fix data quality blockers before STRIDE can recommend a session.",
      reasons,
      evidence: input.evidence,
      allowedAlternatives: [],
      blockedOptions: [
        "TEMPO",
        "INTERVAL",
        "LONG_RUN",
        "EASY_RUN",
        "RECOVERY",
        "REST",
        "CROSS_TRAIN",
      ],
      dataSufficiency: {
        status: "INSUFFICIENT",
        missingInputs: input.dq.missingInputs,
      },
      conflicts,
      triggeredRules: [],
      planWorkoutType: input.planWorkout?.type ?? null,
      coachRuleId: null,
      ruleVersion: DECISION_RULE_VERSION,
      calculationVersion: input.calculationVersion,
      generatedAt,
    };
  }

  const primary = input.coachPrimary;
  const primaryRec =
    mapWorkoutToRecommendation(primary.output?.workoutType as WorkoutType) ??
    "EASY_RUN";

  const recommendation = primaryRec;
  let status: DecisionStatus = "READY";

  reasons.push({
    code: `RULE_${primary.ruleId}`,
    message: primary.reason || primary.output?.description || "Primary coach rule.",
    severity: primary.safety ? "WARNING" : "INFO",
  });

  if (primary.safety) {
    for (const opt of intensityBlockedSet()) blocked.add(opt);
    status = primaryRec === "REST" || primaryRec === "RECOVERY" ? "BLOCKED" : "MODIFIED";
    reasons.push({
      code: "SAFETY_CONSTRAINT",
      message:
        "Safety constraint is active — intensity options are blocked until signals improve.",
      severity: "BLOCKING",
    });
  }

  const planRec = mapWorkoutToRecommendation(input.planWorkout?.type ?? null);
  if (planRec && planRec !== recommendation) {
    if (INTENSITY_RANK[planRec] > INTENSITY_RANK[recommendation]) {
      conflicts.push({
        code: "PLAN_VS_ENGINE",
        message: `Plan suggested ${planRec}, engine kept ${recommendation} (higher-priority constraints).`,
        preferred: recommendation,
        deferred: planRec,
      });
      reasons.push({
        code: "PLAN_MODIFIED",
        message: `Today's plan (${input.planWorkout?.title ?? planRec}) was overridden by ${recommendationLabel(recommendation)}.`,
        severity: "WARNING",
      });
      blocked.add(planRec);
      if (status === "READY") status = "MODIFIED";
    } else if (!primary.safety) {
      // Plan is easier or equal — note alignment / optional plan hint
      reasons.push({
        code: "PLAN_ALIGNED",
        message: `Training plan today: ${input.planWorkout?.title ?? planRec}.`,
        severity: "INFO",
      });
    }
  }

  if (input.dq.dataSufficiency === "PARTIAL") {
    reasons.push({
      code: "DQ_PARTIAL",
      message: "Some decision inputs are partial — confidence is reduced.",
      severity: "WARNING",
    });
  }

  if (safetyTriggered.length > 1) {
    conflicts.push({
      code: "MULTI_SAFETY",
      message: `Multiple safety rules fired: ${safetyTriggered.map((s) => s.ruleId).join(", ")}. Highest priority won.`,
      preferred: safetyTriggered[0]!.ruleId,
      deferred: safetyTriggered
        .slice(1)
        .map((s) => s.ruleId)
        .join(", "),
    });
  }

  const blockedOptions = [...blocked];
  const allowedAlternatives = alternativesFor(recommendation, blocked);

  const title = primary.output?.title ?? recommendationLabel(recommendation);
  const description =
    primary.output?.description ??
    reasons.map((r) => r.message).join(" ");
  const summary =
    status === "BLOCKED"
      ? `${title} — safety limits intensity today.`
      : status === "MODIFIED"
        ? `${title} — plan adjusted for constraints.`
        : title;

  return {
    userId: input.userId ?? "owner",
    decisionDate: input.decisionDate,
    recommendation,
    status,
    summary,
    reasons,
    evidence: input.evidence,
    allowedAlternatives,
    blockedOptions,
    dataSufficiency: {
      status: input.dq.dataSufficiency,
      missingInputs: input.dq.missingInputs,
    },
    conflicts,
    triggeredRules: triggered.slice(0, 5).map((t) => ({
      ruleId: t.ruleId,
      ruleVersion: t.ruleVersion,
      priority: t.priority,
      safety: t.safety,
    })),
    planWorkoutType: input.planWorkout?.type ?? null,
    coachRuleId: primary.ruleId,
    title,
    description,
    suggestedDistanceKm: primary.output?.suggestedDistanceKm,
    suggestedDurationMinutes: primary.output?.suggestedDurationMinutes,
    suggestedZone: primary.output?.suggestedZone,
    ruleVersion: DECISION_RULE_VERSION,
    calculationVersion: input.calculationVersion,
    generatedAt,
  };
}
