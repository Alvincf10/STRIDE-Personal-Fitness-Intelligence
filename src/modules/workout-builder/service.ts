import { Types } from "mongoose";
import { connectMongo } from "@/lib/database/mongoose";
import { TrainingWorkout } from "@/models/TrainingWorkout";
import {
  getWorkoutPrescription,
  parseWorkoutType,
  type PrescriptionWorkoutType,
  type WorkoutPrescription,
} from "@/modules/workout-prescription";
import { defaultWorkoutName, buildTemplateSteps } from "./templates";
import type { StructuredWorkoutDraft, WorkoutStep } from "./types";
import {
  estimateWorkoutTotals,
  validateWorkoutSteps,
} from "./validation";

export function buildStructuredWorkout(input: {
  workoutType: PrescriptionWorkoutType | string;
  prescription: WorkoutPrescription;
  name?: string;
  sessionDate?: string | null;
  steps?: WorkoutStep[];
}): StructuredWorkoutDraft {
  const workoutType =
    parseWorkoutType(String(input.workoutType)) ?? input.prescription.workoutType;

  const steps =
    input.steps ?? buildTemplateSteps(workoutType, input.prescription);
  const totals = estimateWorkoutTotals(steps);

  return {
    type: workoutType,
    name: input.name ?? defaultWorkoutName(workoutType, input.sessionDate),
    steps,
    plannedDistanceMeters: totals.plannedDistanceMeters,
    plannedDurationSeconds: totals.plannedDurationSeconds,
    prescription: input.prescription,
  };
}

export async function previewStructuredWorkout(input: {
  workoutType: string;
  sessionDate?: string;
  name?: string;
  applyDecisionGate?: boolean;
}): Promise<
  StructuredWorkoutDraft & {
    validation: ReturnType<typeof validateWorkoutSteps>;
  }
> {
  const workoutType = parseWorkoutType(input.workoutType);
  if (!workoutType) {
    throw new Error("Invalid workout type");
  }

  const prescription = await getWorkoutPrescription({
    workoutType,
    applyDecisionGate: input.applyDecisionGate !== false,
  });

  const draft = buildStructuredWorkout({
    workoutType,
    prescription,
    name: input.name,
    sessionDate: input.sessionDate,
  });

  return {
    ...draft,
    validation: validateWorkoutSteps(draft.steps),
  };
}

function prescriptionFields(prescription: WorkoutPrescription) {
  return {
    paceSource: prescription.pace.source,
    hrZoneSource: prescription.heartRate.source,
    calculationVersion: prescription.calculationVersion,
    evidenceRefs: prescription.pace.evidenceRefs.map((e) => e.id),
    sufficiency: prescription.dataSufficiency,
    snapshot: prescription,
  };
}

export async function createTrainingWorkout(input: {
  workoutType: string;
  fitnessGoalId?: string;
  sessionDate?: string;
  name?: string;
  steps?: WorkoutStep[];
  applyDecisionGate?: boolean;
}) {
  const preview = await previewStructuredWorkout({
    workoutType: input.workoutType,
    sessionDate: input.sessionDate,
    name: input.name,
    applyDecisionGate: input.applyDecisionGate,
  });

  const issues = input.steps
    ? validateWorkoutSteps(input.steps)
    : preview.validation;
  if (issues.length) {
    const err = new Error(issues.map((i) => i.message).join(" "));
    (err as Error & { issues: typeof issues }).issues = issues;
    throw err;
  }

  const steps = input.steps ?? preview.steps;
  const totals = estimateWorkoutTotals(steps);
  const syncStatus = preview.prescription.decisionGate.allowed
    ? preview.prescription.pace.available ||
      preview.prescription.heartRate.available
      ? "ready"
      : "draft"
    : "blocked";

  await connectMongo();
  const doc = await TrainingWorkout.create({
    fitnessGoalId: input.fitnessGoalId
      ? new Types.ObjectId(input.fitnessGoalId)
      : undefined,
    sessionDate: input.sessionDate,
    type: preview.type,
    name: input.name ?? preview.name,
    steps,
    prescription: prescriptionFields(preview.prescription),
    sync: {
      status: syncStatus,
      provider: null,
      externalWorkoutId: null,
      payloadVersion: 1,
      syncedAt: null,
      errorCode:
        syncStatus === "blocked" ? "TRAINING_DECISION_BLOCKED" : null,
      idempotencyKey: input.sessionDate
        ? `session:${input.sessionDate}:${preview.type}`
        : null,
    },
    plannedDistanceMeters: totals.plannedDistanceMeters,
    plannedDurationSeconds: totals.plannedDurationSeconds,
  });

  return doc.toObject();
}

export async function getTrainingWorkout(id: string) {
  await connectMongo();
  return TrainingWorkout.findById(id).lean();
}

export async function listTrainingWorkouts(filter?: {
  fitnessGoalId?: string;
  sessionDate?: string;
  limit?: number;
}) {
  await connectMongo();
  const query: Record<string, unknown> = {};
  if (filter?.fitnessGoalId) {
    query.fitnessGoalId = new Types.ObjectId(filter.fitnessGoalId);
  }
  if (filter?.sessionDate) query.sessionDate = filter.sessionDate;
  return TrainingWorkout.find(query)
    .sort({ sessionDate: -1, updatedAt: -1 })
    .limit(Math.min(100, filter?.limit ?? 40))
    .lean();
}

export async function updateTrainingWorkout(
  id: string,
  patch: {
    name?: string;
    steps?: WorkoutStep[];
  }
) {
  await connectMongo();
  const existing = await TrainingWorkout.findById(id);
  if (!existing) return null;

  if (patch.steps) {
    const issues = validateWorkoutSteps(patch.steps);
    if (issues.length) {
      const err = new Error(issues.map((i) => i.message).join(" "));
      (err as Error & { issues: typeof issues }).issues = issues;
      throw err;
    }
    existing.steps = patch.steps as typeof existing.steps;
    const totals = estimateWorkoutTotals(patch.steps);
    existing.plannedDistanceMeters = totals.plannedDistanceMeters;
    existing.plannedDurationSeconds = totals.plannedDurationSeconds;
    if (
      existing.sync?.status === "synced" ||
      existing.sync?.status === "ready"
    ) {
      existing.sync.status = "updated";
      existing.sync.payloadVersion = (existing.sync.payloadVersion ?? 1) + 1;
    }
  }
  if (patch.name) existing.name = patch.name;
  await existing.save();
  return existing.toObject();
}
