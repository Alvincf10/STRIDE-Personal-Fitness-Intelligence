import { Schema, model, models, type InferSchemaType } from "mongoose";

const AISettingsSchema = new Schema(
  {
    provider: {
      type: String,
      enum: ["deepseek"],
      required: true,
      default: "deepseek",
    },
    enabled: { type: Boolean, required: true, default: false },
    model: { type: String, required: true, default: "deepseek-chat" },
    encryptedApiKey: { type: String },
    baseUrl: { type: String },
    language: {
      type: String,
      enum: ["id", "en"],
      required: true,
      default: "id",
    },
    dailyTokenLimit: { type: Number },
    lastTestedAt: { type: Date },
    lastTestStatus: {
      type: String,
      enum: ["success", "failed"],
    },
    lastTestError: { type: String },
  },
  { timestamps: true }
);

export type AISettingsDocument = InferSchemaType<typeof AISettingsSchema> & {
  _id: Schema.Types.ObjectId;
};

export const AISettings =
  models.AISettings || model("AISettings", AISettingsSchema, "ai_settings");
