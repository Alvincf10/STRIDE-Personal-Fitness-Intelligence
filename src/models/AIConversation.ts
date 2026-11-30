import { Schema, model, models, type InferSchemaType } from "mongoose";

const AIConversationSchema = new Schema(
  {
    title: { type: String, required: true, default: "New conversation" },
    status: {
      type: String,
      enum: ["active", "archived"],
      required: true,
      default: "active",
    },
    lastMessageAt: { type: Date },
    messageCount: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

export type AIConversationDocument = InferSchemaType<
  typeof AIConversationSchema
> & {
  _id: Schema.Types.ObjectId;
};

export const AIConversation =
  models.AIConversation ||
  model("AIConversation", AIConversationSchema, "ai_conversations");
