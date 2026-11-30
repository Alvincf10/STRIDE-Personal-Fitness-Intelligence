import { Schema, model, models, type InferSchemaType } from "mongoose";

const PlanChangeSchema = new Schema(
  {
    date: { type: String },
    weekIndex: { type: Number },
    field: { type: String, required: true },
    from: { type: String },
    to: { type: String },
    reason: { type: String, required: true },
  },
  { _id: false }
);

const SafetyCheckSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    status: {
      type: String,
      enum: ["pass", "warn", "fail"],
      required: true,
    },
    detail: { type: String },
  },
  { _id: false }
);

const AIPlanProposalSchema = new Schema(
  {
    goalId: { type: Schema.Types.ObjectId, ref: "FitnessGoal", required: true },
    goalTitle: { type: String, required: true },
    proposalType: {
      type: String,
      enum: ["adjust_next_week"],
      required: true,
      default: "adjust_next_week",
    },
    status: {
      type: String,
      enum: ["proposed", "approved", "rejected"],
      required: true,
      default: "proposed",
    },
    summary: { type: String, required: true },
    rationale: { type: String, required: true },
    changes: { type: [PlanChangeSchema], default: [] },
    safetyChecks: { type: [SafetyCheckSchema], default: [] },
    evidenceIds: { type: [String], default: [] },
    contextVersion: { type: String, required: true },
    promptVersion: { type: String, required: true },
    model: { type: String, required: true },
    generatedAt: { type: Date, required: true, default: Date.now },
    decidedAt: { type: Date },
  },
  { timestamps: true }
);

AIPlanProposalSchema.index({ goalId: 1, createdAt: -1 });

export type AIPlanProposalDocument = InferSchemaType<
  typeof AIPlanProposalSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const AIPlanProposal =
  models.AIPlanProposal ||
  model("AIPlanProposal", AIPlanProposalSchema, "ai_plan_proposals");
