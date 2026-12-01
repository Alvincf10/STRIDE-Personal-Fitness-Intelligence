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

const AdjustmentSnapshotSchema = new Schema(
  {
    plannedWeeklyKm: { type: Number, required: true },
    proposedWeeklyKm: { type: Number, required: true },
    proposedWorkouts: { type: [Schema.Types.Mixed], default: [] },
    constraints: {
      recoveryStatus: { type: String, required: true },
      formScore: { type: Number, default: null },
      missedSessions: { type: Number, required: true },
    },
  },
  { _id: false }
);

/**
 * PRD statuses: draft | pending_approval | approved | rejected | expired
 * `proposed` kept as legacy synonym of pending_approval for existing docs.
 */
export const PLAN_PROPOSAL_STATUSES = [
  "draft",
  "pending_approval",
  "proposed",
  "approved",
  "rejected",
  "expired",
] as const;

export type PlanProposalStatus = (typeof PLAN_PROPOSAL_STATUSES)[number];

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
      enum: PLAN_PROPOSAL_STATUSES,
      required: true,
      default: "pending_approval",
    },
    summary: { type: String, required: true },
    rationale: { type: String, required: true },
    changes: { type: [PlanChangeSchema], default: [] },
    safetyChecks: { type: [SafetyCheckSchema], default: [] },
    evidenceIds: { type: [String], default: [] },
    contextVersion: { type: String, required: true },
    promptVersion: { type: String, required: true },
    model: { type: String, required: true },
    adjustmentSnapshot: { type: AdjustmentSnapshotSchema },
    validationErrors: { type: [String], default: [] },
    expiresAt: { type: Date },
    generatedAt: { type: Date, required: true, default: Date.now },
    decidedAt: { type: Date },
  },
  { timestamps: true }
);

AIPlanProposalSchema.index({ goalId: 1, createdAt: -1 });
AIPlanProposalSchema.index({ status: 1, expiresAt: 1 });

export type AIPlanProposalDocument = InferSchemaType<
  typeof AIPlanProposalSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const AIPlanProposal =
  models.AIPlanProposal ||
  model("AIPlanProposal", AIPlanProposalSchema, "ai_plan_proposals");
