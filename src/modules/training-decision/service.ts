import { connectMongo } from "@/lib/database/mongoose";
import { metersToKm } from "@/lib/utils/units";
import { Activity, TrainingDecisionModel } from "@/models";
import { getCalculationEngineVersion } from "@/modules/calculation-engine";
import { getDataQualitySnapshot } from "@/modules/data-quality/snapshot";
import { isBlockedStatus } from "@/modules/data-quality/status";
import { getHrZoneIntelligence } from "@/modules/hr-zones/service";
import { getLatestBaselines } from "@/modules/personal-intelligence/baselines";
import { getGoalProgress } from "@/modules/race-goals/service";
import { evaluateWeeklyVolume } from "@/modules/recommendations/rules";
import { VOLUME_REVIEW_THRESHOLD_PERCENT } from "@/modules/recommendations/volume-guards";
import { getRecoveryOverview } from "@/modules/recovery/service";
import {
  evaluateCoachRules,
  resolveCoachRecommendation,
  type CoachEvidence,
} from "@/modules/running-coach/rules-registry";
import { getTrainingLoad } from "@/modules/training-load/service";
import { resolveTrainingDecision } from "./resolve";
import { DECISION_RULE_VERSION } from "./thresholds";
import type {
  DecisionEvidence,
  PlanDayHint,
  TrainingDecision,
} from "./types";

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date): Date {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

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

async function planWorkoutForDate(dateKey: string): Promise<PlanDayHint> {
  try {
    const goals = await getGoalProgress();
    for (const row of goals) {
      const plan = row.progress.plan;
      if (!plan?.available) continue;
      for (const week of plan.weeks) {
        const hit = week.workouts.find((w) => w.date === dateKey);
        if (hit) {
          return {
            type: hit.type,
            title: hit.title,
            distanceKm: hit.distanceKm,
          };
        }
      }
    }
  } catch {
    // Goals optional for decision.
  }
  return null;
}

function toStored(decision: TrainingDecision) {
  return {
    userId: decision.userId,
    decisionDate: decision.decisionDate,
    recommendation: decision.recommendation,
    status: decision.status,
    summary: decision.summary,
    reasons: decision.reasons,
    evidence: decision.evidence,
    allowedAlternatives: decision.allowedAlternatives,
    blockedOptions: decision.blockedOptions,
    dataSufficiency: decision.dataSufficiency,
    conflicts: decision.conflicts,
    triggeredRules: decision.triggeredRules,
    planWorkoutType: decision.planWorkoutType,
    coachRuleId: decision.coachRuleId,
    title: decision.title,
    description: decision.description,
    suggestedDistanceKm: decision.suggestedDistanceKm,
    suggestedDurationMinutes: decision.suggestedDurationMinutes,
    suggestedZone: decision.suggestedZone,
    ruleVersion: decision.ruleVersion,
    calculationVersion: decision.calculationVersion,
    generatedAt: new Date(decision.generatedAt),
    invalidatedAt: null,
  };
}

function fromStored(doc: Record<string, unknown>): TrainingDecision {
  return {
    userId: String(doc.userId ?? "owner"),
    decisionDate: String(doc.decisionDate),
    recommendation: doc.recommendation as TrainingDecision["recommendation"],
    status: doc.status as TrainingDecision["status"],
    summary: String(doc.summary),
    reasons: (doc.reasons as TrainingDecision["reasons"]) ?? [],
    evidence: (doc.evidence as TrainingDecision["evidence"]) ?? [],
    allowedAlternatives:
      (doc.allowedAlternatives as TrainingDecision["allowedAlternatives"]) ??
      [],
    blockedOptions:
      (doc.blockedOptions as TrainingDecision["blockedOptions"]) ?? [],
    dataSufficiency: doc.dataSufficiency as TrainingDecision["dataSufficiency"],
    conflicts: (doc.conflicts as TrainingDecision["conflicts"]) ?? [],
    triggeredRules:
      (doc.triggeredRules as TrainingDecision["triggeredRules"]) ?? [],
    planWorkoutType: (doc.planWorkoutType as string | null) ?? null,
    coachRuleId: (doc.coachRuleId as string | null) ?? null,
    title: doc.title as string | undefined,
    description: doc.description as string | undefined,
    suggestedDistanceKm: doc.suggestedDistanceKm as
      | { min: number; max: number }
      | undefined,
    suggestedDurationMinutes: doc.suggestedDurationMinutes as
      | { min: number; max: number }
      | undefined,
    suggestedZone: doc.suggestedZone as string | undefined,
    ruleVersion: String(doc.ruleVersion),
    calculationVersion: String(doc.calculationVersion),
    generatedAt:
      doc.generatedAt instanceof Date
        ? doc.generatedAt.toISOString()
        : String(doc.generatedAt),
  };
}

export async function invalidateTrainingDecisions(
  fromDate?: string
): Promise<number> {
  await connectMongo();
  const filter: Record<string, unknown> = { invalidatedAt: null };
  if (fromDate) {
    filter.decisionDate = { $gte: fromDate };
  }
  const result = await TrainingDecisionModel.updateMany(filter, {
    $set: { invalidatedAt: new Date() },
  });
  return result.modifiedCount ?? 0;
}

export async function computeTrainingDecision(
  reference: Date = new Date()
): Promise<TrainingDecision> {
  await connectMongo();
  const now = startOfUtcDay(reference);
  const decisionDate = dayKey(now);

  const [
    recovery,
    baselines,
    currentKm,
    previousKm,
    recentRuns,
    load,
    zones,
    dq,
    planWorkout,
  ] = await Promise.all([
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
    getDataQualitySnapshot(),
    planWorkoutForDate(decisionDate),
  ]);

  const volume = evaluateWeeklyVolume(
    currentKm,
    previousKm,
    VOLUME_REVIEW_THRESHOLD_PERCENT
  );
  const weeklyBaseline = baselines.find((b) => b.metric === "weekly_distance");
  const ranToday = recentRuns.some(
    (r) => dayKey(new Date(r.startedAt)) === decisionDate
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

  const coachEvidence: CoachEvidence[] = [
    { metric: "recoveryStatus", value: recovery.status },
    { metric: "currentWeekKm", value: Number(currentKm.toFixed(2)), unit: "km" },
    {
      metric: "previousWeekKm",
      value: Number(previousKm.toFixed(2)),
      unit: "km",
    },
    { metric: "daysSinceLastRun", value: daysSinceLast, unit: "days" },
    { metric: "ranToday", value: ranToday ? "yes" : "no" },
  ];
  if (formScore != null) {
    coachEvidence.push({
      metric: "formScore",
      value: Number(formScore.toFixed(1)),
    });
  }
  if (zone2Percent != null) {
    coachEvidence.push({
      metric: "zone2Percent14d",
      value: zone2Percent,
      unit: "%",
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
    evidence: coachEvidence,
  });
  const resolved = resolveCoachRecommendation(evaluations);

  const coachFeature = dq.readiness.find((f) => f.featureId === "coach");
  const blockedFeatures = dq.readiness.filter((f) => isBlockedStatus(f.status));
  const missingInputs = [
    ...new Set(blockedFeatures.flatMap((f) => f.missingMetrics ?? [])),
  ];
  if (!formHistorySufficient) missingInputs.push("form_history");
  if (recovery.status === "insufficient_data") {
    missingInputs.push("recovery_signals");
  }

  let dqSufficiency: "SUFFICIENT" | "PARTIAL" | "INSUFFICIENT" = "SUFFICIENT";
  if (recentRuns.length === 0 && recovery.status === "insufficient_data") {
    dqSufficiency = "INSUFFICIENT";
  } else if (
    blockedFeatures.length > 0 ||
    !formHistorySufficient ||
    recovery.status === "insufficient_data" ||
    (coachFeature &&
      (coachFeature.status === "partial" ||
        coachFeature.status === "stale" ||
        isBlockedStatus(coachFeature.status)))
  ) {
    dqSufficiency = "PARTIAL";
  }

  const evidence: DecisionEvidence[] = coachEvidence.map((e) => ({
    source: "deterministic_coach_inputs",
    metricKey: e.metric,
    value: e.value,
    unit: e.unit,
    observedAt: generatedEvidenceAt(now),
    calculationVersion: getCalculationEngineVersion(),
  }));
  evidence.push({
    source: "data_quality",
    metricKey: "featuresBlocked",
    value: dq.summary.featuresBlocked,
    observedAt: generatedEvidenceAt(now),
  });
  if (planWorkout) {
    evidence.push({
      source: "training_plan",
      metricKey: "planWorkoutType",
      value: planWorkout.type,
      observedAt: decisionDate,
    });
  }
  if (load.available) {
    evidence.push({
      source: "training_load",
      metricKey: "formScore",
      value: formScore ?? undefined,
      calculationVersion: load.calculationVersion,
      observedAt: load.evaluatedAt,
    });
  }
  evidence.push({
    source: "recovery",
    metricKey: "recoveryStatus",
    value: recovery.status,
    calculationVersion: recovery.calculationVersion,
    observedAt: recovery.latestDate,
  });

  const decision = resolveTrainingDecision({
    decisionDate,
    calculationVersion: getCalculationEngineVersion(),
    coachPrimary: resolved.primary,
    coachEvaluations: evaluations,
    planWorkout,
    dq: {
      coachFeatureStatus: coachFeature?.status ?? "unknown",
      blockingLabels: blockedFeatures.map(
        (f) => f.nextAction || f.explanation || f.label
      ),
      missingInputs,
      dataSufficiency: dqSufficiency,
    },
    evidence,
  });

  await persistTrainingDecision(decision);

  return decision;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

/**
 * Archive the current latest row, then insert a new latest.
 * Retries with upsert if a concurrent writer wins the unique partial index race.
 */
async function persistTrainingDecision(decision: TrainingDecision) {
  await ensureTrainingDecisionIndexes();
  const stored = toStored(decision);

  await TrainingDecisionModel.updateMany(
    {
      userId: decision.userId,
      decisionDate: decision.decisionDate,
      invalidatedAt: null,
    },
    { $set: { invalidatedAt: new Date() } }
  );

  try {
    await TrainingDecisionModel.create(stored);
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    await TrainingDecisionModel.findOneAndUpdate(
      {
        userId: decision.userId,
        decisionDate: decision.decisionDate,
        invalidatedAt: null,
      },
      { $set: stored },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
}

let trainingDecisionIndexesReady: Promise<void> | null = null;

/** Migrate legacy unique(userId,decisionDate) → partial unique on invalidatedAt:null. */
export async function ensureTrainingDecisionIndexes() {
  if (!trainingDecisionIndexesReady) {
    trainingDecisionIndexesReady = (async () => {
      await connectMongo();
      const collection = TrainingDecisionModel.collection;
      const indexes = await collection.indexes();
      const legacy = indexes.find(
        (idx) =>
          idx.name === "userId_1_decisionDate_1" &&
          idx.unique === true &&
          !idx.partialFilterExpression
      );
      if (legacy?.name) {
        await collection.dropIndex(legacy.name);
      }
      await TrainingDecisionModel.createIndexes();
    })().catch((error) => {
      trainingDecisionIndexesReady = null;
      throw error;
    });
  }
  await trainingDecisionIndexesReady;
}

function generatedEvidenceAt(now: Date) {
  return now.toISOString();
}

export async function getTrainingDecision(options?: {
  date?: string;
  forceRefresh?: boolean;
}): Promise<TrainingDecision> {
  await connectMongo();
  await ensureTrainingDecisionIndexes();
  const date = options?.date ?? dayKey(new Date());
  const reference = startOfUtcDay(new Date(`${date}T00:00:00Z`));

  if (!options?.forceRefresh) {
    const existing = await TrainingDecisionModel.findOne({
      userId: "owner",
      decisionDate: date,
      invalidatedAt: null,
      ruleVersion: DECISION_RULE_VERSION,
    }).lean();
    if (existing) {
      return fromStored(existing as unknown as Record<string, unknown>);
    }
  }

  return computeTrainingDecision(reference);
}

export async function recalculateTrainingDecision(date?: string) {
  const key = date ?? dayKey(new Date());
  await invalidateTrainingDecisions(key);
  return computeTrainingDecision(startOfUtcDay(new Date(`${key}T00:00:00Z`)));
}

export async function listTrainingDecisionHistory(options?: {
  date?: string;
  limit?: number;
}) {
  await connectMongo();
  const filter: Record<string, unknown> = { userId: "owner" };
  if (options?.date) filter.decisionDate = options.date;
  const rows = await TrainingDecisionModel.find(filter)
    .sort({ decisionDate: -1, generatedAt: -1 })
    .limit(Math.min(100, Math.max(1, options?.limit ?? 30)))
    .lean();
  return rows.map((row) => ({
    ...fromStored(row as unknown as Record<string, unknown>),
    id: String(row._id),
    invalidatedAt: row.invalidatedAt
      ? new Date(row.invalidatedAt).toISOString()
      : null,
    userOutcome: row.userOutcome ?? null,
    isLatest: row.invalidatedAt == null,
  }));
}

export type DecisionOutcomeStatus =
  | "followed"
  | "modified"
  | "skipped"
  | "not_applicable";

export async function recordDecisionOutcome(input: {
  decisionId?: string;
  date?: string;
  status: DecisionOutcomeStatus;
  note?: string;
}) {
  await connectMongo();
  const filter = input.decisionId
    ? { _id: input.decisionId, userId: "owner" }
    : {
        userId: "owner",
        decisionDate: input.date ?? dayKey(new Date()),
        invalidatedAt: null,
      };
  const updated = await TrainingDecisionModel.findOneAndUpdate(
    filter,
    {
      $set: {
        userOutcome: {
          status: input.status,
          notedAt: new Date(),
          note: input.note?.slice(0, 280),
        },
      },
    },
    { new: true }
  ).lean();
  if (!updated) {
    throw new Error("Decision not found for outcome feedback.");
  }
  return {
    id: String(updated._id),
    decisionDate: updated.decisionDate,
    userOutcome: updated.userOutcome,
  };
}
