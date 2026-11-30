import { Schema, model, models, type InferSchemaType } from "mongoose";
import { EvidenceSnapshotSchema } from "./EvidenceSnapshot";

const AIMessageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "AIConversation",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: { type: String, required: true },
    contextVersion: { type: String },
    promptVersion: { type: String },
    model: { type: String },
    evidenceIds: { type: [String], default: [] },
    evidence: { type: [EvidenceSnapshotSchema], default: [] },
    limitations: { type: [String], default: [] },
    fallback: { type: Boolean, default: false },
  },
  { timestamps: true }
);

AIMessageSchema.index({ conversationId: 1, createdAt: 1 });

export type AIMessageDocument = InferSchemaType<typeof AIMessageSchema> & {
  _id: Schema.Types.ObjectId;
};

export const AIMessage =
  models.AIMessage || model("AIMessage", AIMessageSchema, "ai_messages");
