import { Types } from "mongoose";
import { connectMongo } from "@/lib/database/mongoose";
import { paceFromDistanceDuration } from "@/lib/utils/units";
import { Activity } from "@/models";
import { TrainingWorkout } from "@/models/TrainingWorkout";
import { WorkoutReconciliation } from "@/models/WorkoutReconciliation";
import { getGoalProgress } from "@/modules/race-goals/service";
import { parseWorkoutType } from "@/modules/workout-prescription";
import { buildPlannedVsActual, evaluateCompletion } from "./evaluate";
import {
  AUTO_COMPLETE_THRESHOLD,
  decideMatchStatus,
  rankCandidates,
} from "./matcher";
import type {
  ActivityCandidate,
  PlannedSession,
} from "./types";

function idempotencyKey(session: PlannedSession): string {
  const goal = session.fitnessGoalId ?? "nogoal";
  const workout = session.trainingWorkoutId ?? "nosave";
  return `${goal}:${session.sessionDate}:${session.plannedType}:${workout}`;
}

function toCandidate(row: {
  _id: unknown;
  garminActivityId?: string;
  activityType: string;
  startedAt: Date | string;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  averagePaceSecPerKm?: number | null;
  averageHeartRateBpm?: number | null;
  activityName?: string | null;
  rawPayload?: Record<string, unknown> | null;
}): ActivityCandidate {
  const raw = row.rawPayload ?? null;
  const pace =
    row.averagePaceSecPerKm ??
    paceFromDistanceDuration(
      row.distanceMeters ?? 0,
      row.durationSeconds ?? 0
    ) ??
    null;

  return {
    id: String(row._id),
    garminActivityId: row.garminActivityId,
    activityType: row.activityType,
    startedAt: new Date(row.startedAt).toISOString(),
    distanceMeters: row.distanceMeters,
    durationSeconds: row.durationSeconds,
    averagePaceSecPerKm: pace,
    averageHeartRateBpm: row.averageHeartRateBpm,
    activityName: row.activityName,
    rawExternalWorkoutId:
      raw && typeof raw.workoutId === "string"
        ? raw.workoutId
        : raw && typeof raw.workoutId === "number"
          ? String(raw.workoutId)
          : null,
  };
}

async function loadActivitiesAround(
  dates: string[]
): Promise<ActivityCandidate[]> {
  if (!dates.length) return [];
  const sorted = [...dates].sort();
  const start = new Date(`${sorted[0]}T00:00:00.000Z`);
  const end = new Date(`${sorted[sorted.length - 1]}T23:59:59.999Z`);
  await connectMongo();
  const rows = await Activity.find({
    activityType: "running",
    startedAt: { $gte: start, $lte: end },
  })
    .sort({ startedAt: 1 })
    .lean();
  return rows.map((r) => toCandidate(r as never));
}

function sessionFromWorkout(doc: {
  _id: unknown;
  fitnessGoalId?: unknown;
  sessionDate?: string | null;
  type: string;
  name: string;
  plannedDistanceMeters?: number | null;
  plannedDurationSeconds?: number | null;
  prescription?: { snapshot?: unknown } | null;
  sync?: { externalWorkoutId?: string | null } | null;
}): PlannedSession | null {
  if (!doc.sessionDate) return null;
  const snap = doc.prescription?.snapshot as
    | {
        pace?: { minSecPerKm?: number | null; maxSecPerKm?: number | null };
        heartRate?: { minBpm?: number | null; maxBpm?: number | null };
      }
    | null
    | undefined;

  return {
    fitnessGoalId: doc.fitnessGoalId ? String(doc.fitnessGoalId) : null,
    trainingWorkoutId: String(doc._id),
    sessionDate: doc.sessionDate,
    plannedType: doc.type,
    plannedTitle: doc.name,
    plannedDistanceMeters: doc.plannedDistanceMeters ?? null,
    plannedDurationSeconds: doc.plannedDurationSeconds ?? null,
    plannedPaceMinSecPerKm: snap?.pace?.minSecPerKm ?? null,
    plannedPaceMaxSecPerKm: snap?.pace?.maxSecPerKm ?? null,
    plannedHrMin: snap?.heartRate?.minBpm ?? null,
    plannedHrMax: snap?.heartRate?.maxBpm ?? null,
    externalWorkoutId: doc.sync?.externalWorkoutId ?? null,
  };
}

async function collectPlannedSessions(options?: {
  fromDate?: string;
  toDate?: string;
}): Promise<PlannedSession[]> {
  await connectMongo();
  const sessions: PlannedSession[] = [];
  const seen = new Set<string>();

  const workoutQuery: Record<string, unknown> = {
    sessionDate: { $ne: null },
  };
  if (options?.fromDate || options?.toDate) {
    workoutQuery.sessionDate = {
      ...(options.fromDate ? { $gte: options.fromDate } : {}),
      ...(options.toDate ? { $lte: options.toDate } : {}),
    };
  }

  const workouts = await TrainingWorkout.find(workoutQuery).lean();
  for (const w of workouts) {
    const session = sessionFromWorkout(w as never);
    if (!session) continue;
    const key = idempotencyKey(session);
    if (seen.has(key)) continue;
    seen.add(key);
    sessions.push(session);
  }

  // Also include race-plan days that do not yet have a saved TrainingWorkout
  try {
    const progress = await getGoalProgress();
    for (const row of progress) {
      const plan = row.progress.plan;
      if (!plan?.available || !plan.weeks?.length) continue;
      for (const week of plan.weeks) {
        for (const wo of week.workouts) {
          if (wo.type === "rest") continue;
          if (options?.fromDate && wo.date < options.fromDate) continue;
          if (options?.toDate && wo.date > options.toDate) continue;
          const parsed = parseWorkoutType(wo.type) ?? wo.type;
          const session: PlannedSession = {
            fitnessGoalId: String(row.goal._id),
            trainingWorkoutId: null,
            sessionDate: wo.date,
            plannedType: parsed,
            plannedTitle: wo.title,
            plannedDistanceMeters:
              wo.distanceKm != null ? Math.round(wo.distanceKm * 1000) : null,
            plannedDurationSeconds: null,
          };
          const key = idempotencyKey(session);
          // Prefer saved TrainingWorkout if present for same goal/date/type
          const savedKeyPrefix = `${session.fitnessGoalId}:${session.sessionDate}:${session.plannedType}:`;
          const hasSaved = [...seen].some((k) => k.startsWith(savedKeyPrefix) && !k.endsWith(":nosave"));
          if (hasSaved || seen.has(key)) continue;
          seen.add(key);
          sessions.push(session);
        }
      }
    }
  } catch {
    // Goals optional for reconciliation of saved workouts only
  }

  return sessions;
}

async function activitiesAlreadyConfirmed(): Promise<Set<string>> {
  const rows = await WorkoutReconciliation.find({
    status: { $in: ["completed", "partial", "matched"] },
    activityId: { $ne: null },
  })
    .select({ activityId: 1 })
    .lean();
  return new Set(rows.map((r) => String(r.activityId)));
}

async function upsertReconciliation(input: {
  session: PlannedSession;
  source: "auto" | "historical" | "manual" | "sync";
  activities: ActivityCandidate[];
  claimedActivities: Set<string>;
}) {
  const { session, source, activities, claimedActivities } = input;
  const key = idempotencyKey(session);

  const existing = await WorkoutReconciliation.findOne({
    idempotencyKey: key,
  }).lean();

  // Do not silently overwrite manual confirm/reject
  if (
    existing &&
    (existing.status === "completed" ||
      existing.status === "partial" ||
      existing.status === "rejected" ||
      existing.confirmedAt)
  ) {
    if (existing.activityId) {
      claimedActivities.add(String(existing.activityId));
    }
    return existing;
  }

  const sameDay = activities.filter(
    (a) => a.startedAt.slice(0, 10) === session.sessionDate
  );
  const available = sameDay.filter((a) => !claimedActivities.has(a.id));
  const ranked = rankCandidates(session, available);
  const decision = decideMatchStatus(ranked);

  let activity: ActivityCandidate | null = null;
  if (decision.best) {
    activity =
      available.find((a) => a.id === decision.best!.activityId) ?? null;
  }

  // Avoid duplicate activity matching across sessions
  if (
    activity &&
    decision.status === "matched" &&
    decision.best!.confidence >= AUTO_COMPLETE_THRESHOLD
  ) {
    claimedActivities.add(activity.id);
  }

  const plannedVsActual = activity
    ? buildPlannedVsActual(session, activity)
    : null;
  const evaluation = evaluateCompletion(session, activity, plannedVsActual);

  let status = decision.status;
  if (status === "matched") {
    status =
      evaluation.completionStatus === "partial" ? "partial" : "completed";
  }

  const doc = await WorkoutReconciliation.findOneAndUpdate(
    { idempotencyKey: key },
    {
      fitnessGoalId: session.fitnessGoalId
        ? new Types.ObjectId(session.fitnessGoalId)
        : undefined,
      trainingWorkoutId: session.trainingWorkoutId
        ? new Types.ObjectId(session.trainingWorkoutId)
        : undefined,
      sessionDate: session.sessionDate,
      plannedType: session.plannedType,
      plannedTitle: session.plannedTitle,
      plannedDistanceMeters: session.plannedDistanceMeters,
      plannedDurationSeconds: session.plannedDurationSeconds,
      activityId: activity ? new Types.ObjectId(activity.id) : null,
      status,
      matchingMethod: decision.best?.method ?? "none",
      confidence: decision.best?.confidence ?? 0,
      candidateActivityIds: decision.candidates.map((c) => c.activityId),
      plannedVsActual: plannedVsActual ?? undefined,
      evaluation: {
        status: evaluation.status,
        reasons: evaluation.reasons,
        insight: evaluation.insight,
      },
      source,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  if (session.trainingWorkoutId && activity && (status === "completed" || status === "partial" || status === "matched" || status === "needs_review")) {
    await TrainingWorkout.updateOne(
      { _id: session.trainingWorkoutId },
      {
        $set: {
          completionStatus:
            status === "needs_review"
              ? "needs_review"
              : evaluation.completionStatus === "partial"
                ? "partial"
                : status === "completed" || status === "matched"
                  ? "completed"
                  : "matched",
          matchedActivityId: new Types.ObjectId(activity.id),
        },
      }
    );
  } else if (session.trainingWorkoutId && status === "missed") {
    const today = new Date().toISOString().slice(0, 10);
    if (session.sessionDate < today) {
      await TrainingWorkout.updateOne(
        { _id: session.trainingWorkoutId },
        { $set: { completionStatus: "missed", matchedActivityId: null } }
      );
    }
  }

  return doc;
}

export async function reconcileSessions(options?: {
  fromDate?: string;
  toDate?: string;
  source?: "auto" | "historical" | "sync";
}) {
  const source = options?.source ?? "auto";
  const sessions = await collectPlannedSessions({
    fromDate: options?.fromDate,
    toDate: options?.toDate,
  });

  const dates = sessions.map((s) => s.sessionDate);
  const activities = await loadActivitiesAround(dates);
  const claimed = await activitiesAlreadyConfirmed();

  // Process chronologically so earlier sessions claim activities first
  sessions.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));

  const results = [];
  for (const session of sessions) {
    const doc = await upsertReconciliation({
      session,
      source,
      activities,
      claimedActivities: claimed,
    });
    results.push(doc);
  }

  return {
    scannedSessions: sessions.length,
    records: results.length,
    completed: results.filter((r) => r?.status === "completed").length,
    partial: results.filter((r) => r?.status === "partial").length,
    needsReview: results.filter((r) => r?.status === "needs_review").length,
    missed: results.filter((r) => r?.status === "missed").length,
    items: results,
  };
}

export async function runHistoricalReconciliation() {
  const toDate = new Date().toISOString().slice(0, 10);
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - 120);
  const fromDate = from.toISOString().slice(0, 10);
  return reconcileSessions({ fromDate, toDate, source: "historical" });
}

export async function reconcileAfterActivitySync() {
  const toDate = new Date().toISOString().slice(0, 10);
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - 21);
  const fromDate = from.toISOString().slice(0, 10);
  return reconcileSessions({ fromDate, toDate, source: "sync" });
}

export async function listReconciliations(filter?: {
  status?: string;
  sessionDate?: string;
  limit?: number;
}) {
  await connectMongo();
  const query: Record<string, unknown> = {};
  if (filter?.status) query.status = filter.status;
  if (filter?.sessionDate) query.sessionDate = filter.sessionDate;
  return WorkoutReconciliation.find(query)
    .sort({ sessionDate: -1, updatedAt: -1 })
    .limit(Math.min(200, filter?.limit ?? 50))
    .lean();
}

export async function getReconciliation(id: string) {
  await connectMongo();
  return WorkoutReconciliation.findById(id).lean();
}

export async function confirmReconciliation(
  id: string,
  activityId?: string
) {
  await connectMongo();
  const doc = await WorkoutReconciliation.findById(id);
  if (!doc) return null;

  let activity: ActivityCandidate | null = null;
  const chosenId = activityId ?? (doc.activityId ? String(doc.activityId) : null);
  if (chosenId) {
    const row = await Activity.findById(chosenId).lean();
    if (!row) throw new Error("Activity not found");
    activity = toCandidate(row as never);
  }
  if (!activity) throw new Error("activityId required to confirm");

  const session: PlannedSession = {
    fitnessGoalId: doc.fitnessGoalId ? String(doc.fitnessGoalId) : null,
    trainingWorkoutId: doc.trainingWorkoutId
      ? String(doc.trainingWorkoutId)
      : null,
    sessionDate: doc.sessionDate,
    plannedType: doc.plannedType,
    plannedTitle: doc.plannedTitle ?? undefined,
    plannedDistanceMeters: doc.plannedDistanceMeters,
    plannedDurationSeconds: doc.plannedDurationSeconds,
  };

  const plannedVsActual = buildPlannedVsActual(session, activity);
  const evaluation = evaluateCompletion(session, activity, plannedVsActual);

  doc.activityId = new Types.ObjectId(activity.id);
  doc.status =
    evaluation.completionStatus === "partial" ? "partial" : "completed";
  doc.matchingMethod = "manual";
  doc.confidence = 1;
  doc.plannedVsActual = plannedVsActual as never;
  doc.evaluation = {
    status: evaluation.status,
    reasons: evaluation.reasons,
    insight: evaluation.insight,
  };
  doc.confirmedAt = new Date();
  doc.rejectedAt = null;
  await doc.save();

  if (doc.trainingWorkoutId) {
    await TrainingWorkout.updateOne(
      { _id: doc.trainingWorkoutId },
      {
        $set: {
          completionStatus:
            evaluation.completionStatus === "partial" ? "partial" : "completed",
          matchedActivityId: new Types.ObjectId(activity.id),
        },
      }
    );
  }

  return doc.toObject();
}

export async function rejectReconciliation(id: string) {
  await connectMongo();
  const doc = await WorkoutReconciliation.findById(id);
  if (!doc) return null;

  doc.status = "rejected";
  doc.rejectedAt = new Date();
  doc.confirmedAt = null;
  doc.activityId = null;
  doc.confidence = 0;
  doc.matchingMethod = "manual";
  doc.evaluation = {
    status: "not_completed",
    reasons: ["Manually rejected match."],
    insight: null,
  };
  await doc.save();

  if (doc.trainingWorkoutId) {
    await TrainingWorkout.updateOne(
      { _id: doc.trainingWorkoutId },
      { $set: { completionStatus: "planned", matchedActivityId: null } }
    );
  }

  return doc.toObject();
}

export async function getReconciliationForSession(input: {
  sessionDate: string;
  plannedType?: string;
  fitnessGoalId?: string;
}) {
  await connectMongo();
  const query: Record<string, unknown> = {
    sessionDate: input.sessionDate,
  };
  if (input.plannedType) query.plannedType = input.plannedType;
  if (input.fitnessGoalId) {
    query.fitnessGoalId = new Types.ObjectId(input.fitnessGoalId);
  }
  return WorkoutReconciliation.find(query)
    .sort({ updatedAt: -1 })
    .lean();
}
