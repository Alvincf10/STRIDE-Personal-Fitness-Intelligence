import { Schema, model, models, type InferSchemaType } from "mongoose";

const TrainingDecisionSchema = new Schema(
  {
    userId: { type: String, required: true, default: "owner" },
    decisionDate: { type: String, required: true, index: true },
    recommendation: { type: String, required: true },
    status: { type: String, required: true },
    summary: { type: String, required: true },
    reasons: { type: [Schema.Types.Mixed], default: [] },
    evidence: { type: [Schema.Types.Mixed], default: [] },
    allowedAlternatives: { type: [String], default: [] },
    blockedOptions: { type: [String], default: [] },
    dataSufficiency: {
      status: { type: String, required: true },
      missingInputs: { type: [String], default: [] },
    },
    conflicts: { type: [Schema.Types.Mixed], default: [] },
    triggeredRules: { type: [Schema.Types.Mixed], default: [] },
    planWorkoutType: { type: String },
    coachRuleId: { type: String },
    title: { type: String },
    description: { type: String },
    suggestedDistanceKm: {
      min: { type: Number },
      max: { type: Number },
    },
    suggestedDurationMinutes: {
      min: { type: Number },
      max: { type: Number },
    },
    suggestedZone: { type: String },
    ruleVersion: { type: String, required: true },
    calculationVersion: { type: String, required: true },
    generatedAt: { type: Date, required: true },
    invalidatedAt: { type: Date, default: null },
    /** Observational user outcome — never auto-mutates rules. */
    userOutcome: {
      status: {
        type: String,
        enum: ["followed", "modified", "skipped", "not_applicable"],
      },
      notedAt: { type: Date },
      note: { type: String },
    },
  },
  { timestamps: false }
);

TrainingDecisionSchema.index({ userId: 1, decisionDate: 1, generatedAt: -1 });
TrainingDecisionSchema.index(
  { userId: 1, decisionDate: 1 },
  {
    unique: true,
    partialFilterExpression: { invalidatedAt: null },
  }
);

export type TrainingDecisionDocument = InferSchemaType<
  typeof TrainingDecisionSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const TrainingDecisionModel =
  models.TrainingDecision ||
  model("TrainingDecision", TrainingDecisionSchema, "training_decisions");
