import { Schema, model, models, type InferSchemaType } from "mongoose";

const ReportSnapshotSchema = new Schema(
  {
    reportType: {
      type: String,
      enum: ["weekly_share"],
      required: true,
      default: "weekly_share",
    },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    periodKey: { type: String, required: true, unique: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    provenance: { type: Schema.Types.Mixed, required: true },
    calculationEngineVersion: { type: String, required: true },
    generatedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

export type ReportSnapshotDocument = InferSchemaType<
  typeof ReportSnapshotSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const ReportSnapshot =
  models.ReportSnapshot ||
  model("ReportSnapshot", ReportSnapshotSchema, "report_snapshots");
