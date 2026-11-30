import { Schema, model, models, type InferSchemaType } from "mongoose";

const AIUsageLogSchema = new Schema(
  {
    provider: { type: String, required: true },
    model: { type: String, required: true },
    requestType: { type: String, required: true },
    promptTokens: { type: Number },
    completionTokens: { type: Number },
    totalTokens: { type: Number },
    latencyMs: { type: Number, required: true },
    status: {
      type: String,
      enum: ["success", "failed"],
      required: true,
    },
    errorCode: { type: String },
  },
  { timestamps: true }
);

AIUsageLogSchema.index({ createdAt: -1 });

export type AIUsageLogDocument = InferSchemaType<typeof AIUsageLogSchema> & {
  _id: Schema.Types.ObjectId;
};

export const AIUsageLog =
  models.AIUsageLog || model("AIUsageLog", AIUsageLogSchema, "ai_usage_logs");
