import { Schema, model, models, type InferSchemaType } from "mongoose";

const MetricCompareSchema = new Schema(
  {
    planned: { type: Number, default: null },
    actual: { type: Number, default: null },
    unit: { type: String, default: null },
    delta: { type: Number, default: null },
    withinTarget: { type: Boolean, default: null },
  },
  { _id: false }
);

const WorkoutReconciliationSchema = new Schema(
  {
    fitnessGoalId: {
      type: Schema.Types.ObjectId,
      ref: "FitnessGoal",
      index: true,
    },
    trainingWorkoutId: {
      type: Schema.Types.ObjectId,
      ref: "TrainingWorkout",
      index: true,
    },
    sessionDate: { type: String, required: true, index: true },
    plannedType: { type: String, required: true },
    plannedTitle: { type: String },
    plannedDistanceMeters: { type: Number, default: null },
    plannedDurationSeconds: { type: Number, default: null },
    activityId: {
      type: Schema.Types.ObjectId,
      ref: "Activity",
      index: true,
    },
    status: {
      type: String,
      enum: [
        "pending",
        "matched",
        "completed",
        "partial",
        "needs_review",
        "missed",
        "unmatched",
        "rejected",
      ],
      required: true,
      default: "pending",
      index: true,
    },
    matchingMethod: {
      type: String,
      enum: [
        "garmin_workout_ref",
        "execution_metadata",
        "date_type_target",
        "manual",
        "none",
      ],
      default: "none",
    },
    confidence: { type: Number, default: 0 },
    candidateActivityIds: { type: [String], default: [] },
    plannedVsActual: {
      distance: { type: MetricCompareSchema, default: undefined },
      duration: { type: MetricCompareSchema, default: undefined },
      pace: { type: MetricCompareSchema, default: undefined },
      heartRate: { type: MetricCompareSchema, default: undefined },
      intervals: { type: MetricCompareSchema, default: undefined },
    },
    evaluation: {
      status: {
        type: String,
        enum: [
          "completed_as_planned",
          "completed_with_deviation",
          "partial_completion",
          "not_completed",
          "insufficient_evidence",
        ],
        default: "insufficient_evidence",
      },
      reasons: { type: [String], default: [] },
      insight: { type: String, default: null },
    },
    confirmedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
    source: {
      type: String,
      enum: ["auto", "historical", "manual", "sync"],
      default: "auto",
    },
    /** Idempotency: one open record per session key. */
    idempotencyKey: { type: String, required: true, unique: true, index: true },
  },
  { timestamps: true }
);

WorkoutReconciliationSchema.index({ activityId: 1, status: 1 });
WorkoutReconciliationSchema.index({ sessionDate: 1, plannedType: 1 });

export type WorkoutReconciliationDocument = InferSchemaType<
  typeof WorkoutReconciliationSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const WorkoutReconciliation =
  models.WorkoutReconciliation ||
  model(
    "WorkoutReconciliation",
    WorkoutReconciliationSchema,
    "workout_reconciliations"
  );
