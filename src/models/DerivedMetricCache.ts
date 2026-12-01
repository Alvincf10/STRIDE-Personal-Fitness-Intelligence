import { Schema, model, models, type InferSchemaType } from "mongoose";

const DerivedMetricCacheSchema = new Schema(
  {
    metricId: { type: String, required: true, index: true },
    periodKey: { type: String, required: true },
    calculationVersion: { type: String, required: true },
    engineVersion: { type: String, required: true },
    value: { type: Schema.Types.Mixed, required: true },
    unit: { type: String },
    dataSufficiency: {
      type: String,
      enum: ["sufficient", "limited", "insufficient"],
      required: true,
      default: "insufficient",
    },
    evidenceIds: { type: [String], default: [] },
    calculatedAt: { type: Date, required: true },
    invalidatedAt: { type: Date, default: null },
  },
  { timestamps: false }
);

DerivedMetricCacheSchema.index(
  { metricId: 1, periodKey: 1 },
  { unique: true }
);

export type DerivedMetricCacheDocument = InferSchemaType<
  typeof DerivedMetricCacheSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const DerivedMetricCache =
  models.DerivedMetricCache ||
  model("DerivedMetricCache", DerivedMetricCacheSchema, "derived_metric_cache");
