import { Schema, model, models, type InferSchemaType } from "mongoose";

const StepTargetSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["pace", "hr_zone", "hr_range", "open"],
      required: true,
    },
    min: { type: Number, default: null },
    max: { type: Number, default: null },
    zone: { type: Number, default: null },
    unit: { type: String, default: null },
    priority: {
      type: String,
      enum: ["primary", "secondary"],
      default: "primary",
    },
  },
  { _id: false }
);

const WorkoutStepSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["warmup", "run", "interval", "recovery", "rest", "cooldown", "repeat"],
      required: true,
    },
    durationType: {
      type: String,
      enum: ["time", "distance", "open"],
      required: true,
    },
    durationValue: { type: Number, default: null },
    target: { type: StepTargetSchema, default: null },
    instruction: { type: String, default: null },
    /** For type=repeat: how many times to execute `steps`. */
    repeatCount: { type: Number, default: null },
    steps: { type: [Schema.Types.Mixed], default: undefined },
  },
  { _id: false }
);

const TrainingWorkoutSchema = new Schema(
  {
    fitnessGoalId: { type: Schema.Types.ObjectId, ref: "FitnessGoal", index: true },
    sessionDate: { type: String, index: true },
    type: {
      type: String,
      enum: [
        "easy",
        "long_run",
        "tempo",
        "interval",
        "recovery",
        "race_pace",
        "custom",
      ],
      required: true,
    },
    name: { type: String, required: true },
    steps: { type: [WorkoutStepSchema], default: [] },
    prescription: {
      paceSource: { type: String, default: null },
      hrZoneSource: { type: String, default: null },
      calculationVersion: { type: String, required: true },
      evidenceRefs: { type: [String], default: [] },
      sufficiency: { type: String, default: "insufficient" },
      snapshot: { type: Schema.Types.Mixed, default: null },
    },
    sync: {
      status: {
        type: String,
        enum: [
          "draft",
          "ready",
          "syncing",
          "synced",
          "failed",
          "updated",
          "cancelled",
          "blocked",
        ],
        default: "draft",
      },
      provider: { type: String, default: null },
      externalWorkoutId: { type: String, default: null },
      payloadVersion: { type: Number, default: 1 },
      syncedAt: { type: Date, default: null },
      errorCode: { type: String, default: null },
      idempotencyKey: { type: String, default: null },
    },
    plannedDistanceMeters: { type: Number, default: null },
    plannedDurationSeconds: { type: Number, default: null },
    completionStatus: {
      type: String,
      enum: [
        "planned",
        "matched",
        "completed",
        "partial",
        "missed",
        "needs_review",
        "cancelled",
      ],
      default: "planned",
      index: true,
    },
    matchedActivityId: {
      type: Schema.Types.ObjectId,
      ref: "Activity",
      default: null,
      index: true,
    },
  },
  { timestamps: true }
);

TrainingWorkoutSchema.index(
  { fitnessGoalId: 1, sessionDate: 1, type: 1 },
  { unique: false }
);

export type TrainingWorkoutDocument = InferSchemaType<
  typeof TrainingWorkoutSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const TrainingWorkout =
  models.TrainingWorkout ||
  model("TrainingWorkout", TrainingWorkoutSchema, "training_workouts");
