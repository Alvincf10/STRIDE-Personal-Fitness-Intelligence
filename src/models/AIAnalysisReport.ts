import { Schema, model, models, type InferSchemaType } from "mongoose";
import { EvidenceSnapshotSchema } from "./EvidenceSnapshot";

const AIAnalysisReportSchema = new Schema(
  {
    reportType: {
      type: String,
      enum: ["weekly_review"],
      required: true,
      default: "weekly_review",
    },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    content: { type: Schema.Types.Mixed, required: true },
    evidenceIds: { type: [String], default: [] },
    evidence: { type: [EvidenceSnapshotSchema], default: [] },
    contextVersion: { type: String, required: true },
    promptVersion: { type: String, required: true },
    model: { type: String, required: true },
    provider: { type: String, required: true },
    language: {
      type: String,
      enum: ["id", "en"],
      required: true,
      default: "id",
    },
    status: {
      type: String,
      enum: ["ready", "fallback", "failed"],
      required: true,
      default: "ready",
    },
    validationErrors: { type: [String], default: [] },
    calculationEngineVersion: { type: String },
    provenance: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

AIAnalysisReportSchema.index({ reportType: 1, periodStart: -1 });

export type AIAnalysisReportDocument = InferSchemaType<
  typeof AIAnalysisReportSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const AIAnalysisReport =
  models.AIAnalysisReport ||
  model("AIAnalysisReport", AIAnalysisReportSchema, "ai_analysis_reports");
