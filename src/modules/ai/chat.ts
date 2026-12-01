import { connectMongo } from "@/lib/database/mongoose";
import { AIConversation, AIMessage } from "@/models";
import type { EvidenceSnapshot } from "@/models/EvidenceSnapshot";
import { generateValidated } from "@/modules/ai/ai-call";
import { buildAIContext, contextSummary } from "@/modules/ai/context";
import { buildDeterministicChatFallback } from "@/modules/ai/fallback";
import { classifyIntent, type IntentClassification } from "@/modules/ai/intent";
import {
  buildChatMessages,
  CHAT_PROMPT,
  CHAT_SCHEMA_TEXT,
} from "@/modules/ai/prompts";
import { getAISettingsView, getResolvedProviderConfig } from "@/modules/ai/settings";
import {
  AIError,
  toAIError,
  type AIChatMessage,
  type AILanguage,
} from "@/modules/ai/types";
import {
  buildCoachAuthority,
  detectCoachConflict,
} from "@/modules/ai/conflict";
import {
  validateChatResponse,
  type ChatResponseContent,
} from "@/modules/ai/validation";

const HISTORY_LIMIT = 8;

type ConversationLike = {
  _id: unknown;
  title: string;
  status: string;
  messageCount?: number;
  lastMessageAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};

type MessageLike = {
  _id: unknown;
  conversationId: unknown;
  role: string;
  content: string;
  contextVersion?: string | null;
  promptVersion?: string | null;
  model?: string | null;
  evidenceIds?: string[];
  evidence?: EvidenceSnapshot[];
  limitations?: string[];
  fallback?: boolean;
  createdAt?: Date;
};

export type SerializedConversation = {
  id: string;
  title: string;
  status: string;
  messageCount: number;
  lastMessageAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type SerializedMessage = {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  contextVersion: string | null;
  promptVersion: string | null;
  model: string | null;
  evidenceIds: string[];
  evidence: EvidenceSnapshot[];
  limitations: string[];
  fallback: boolean;
  createdAt: string | null;
};

export function serializeConversation(
  conversation: ConversationLike
): SerializedConversation {
  return {
    id: String(conversation._id),
    title: conversation.title,
    status: conversation.status,
    messageCount: conversation.messageCount ?? 0,
    lastMessageAt: conversation.lastMessageAt
      ? new Date(conversation.lastMessageAt).toISOString()
      : null,
    createdAt: conversation.createdAt
      ? new Date(conversation.createdAt).toISOString()
      : null,
    updatedAt: conversation.updatedAt
      ? new Date(conversation.updatedAt).toISOString()
      : null,
  };
}

export function serializeMessage(message: MessageLike): SerializedMessage {
  return {
    id: String(message._id),
    conversationId: String(message.conversationId),
    role: message.role === "assistant" ? "assistant" : "user",
    content: message.content,
    contextVersion: message.contextVersion ?? null,
    promptVersion: message.promptVersion ?? null,
    model: message.model ?? null,
    evidenceIds: message.evidenceIds ?? [],
    evidence: message.evidence ?? [],
    limitations: message.limitations ?? [],
    fallback: Boolean(message.fallback),
    createdAt: message.createdAt
      ? new Date(message.createdAt).toISOString()
      : null,
  };
}

function conversationTitle(message: string) {
  const clean = message.replace(/\s+/g, " ").trim();
  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
}

export async function sendChatMessage(input: {
  message: string;
  conversationId?: string;
  language?: AILanguage;
}) {
  await connectMongo();
  const message = input.message.trim();
  const aiSettings = await getAISettingsView();
  const language = input.language ?? aiSettings.language;

  let conversation: ConversationLike;
  if (input.conversationId) {
    const found = await AIConversation.findById(input.conversationId).lean();
    if (!found) {
      throw new AIError("AI_INVALID_RESPONSE", "Conversation not found.", {
        status: 404,
      });
    }
    conversation = found as ConversationLike;
  } else {
    const created = await AIConversation.create({
      title: conversationTitle(message),
      lastMessageAt: new Date(),
    });
    conversation = created.toObject() as ConversationLike;
  }

  const conversationObjectId = conversation._id;
  const historyDocs = await AIMessage.find({
    conversationId: conversationObjectId,
  })
    .sort({ createdAt: -1 })
    .limit(HISTORY_LIMIT)
    .lean();
  const history: AIChatMessage[] = historyDocs
    .slice()
    .reverse()
    .map((doc) => ({
      role: doc.role === "assistant" ? "assistant" : "user",
      content: doc.content,
    }));

  const userMessage = await AIMessage.create({
    conversationId: conversationObjectId,
    role: "user",
    content: message,
  });

  const classification: IntentClassification = classifyIntent(message);
  const context = await buildAIContext({
    intent: classification.intent,
    tools: classification.tools,
  });

  let content: ChatResponseContent | null = null;
  let fallback = true;
  let model = "deterministic-fallback";
  let validationErrors: string[] = [];
  let notice: string | null = null;
  let aiAvailable = false;

  if (context.evidence.length === 0) {
    validationErrors = ["No STRIDE evidence was available for this question."];
    notice = "STRIDE has no evidence for this question yet, so no AI answer was generated.";
    content = buildDeterministicChatFallback(context, message, language);
  } else {
    try {
      const config = await getResolvedProviderConfig();
      aiAvailable = true;
      model = config.model;
      const generation = await generateValidated<ChatResponseContent>({
        config,
        requestType: "chat",
        language,
        messages: buildChatMessages({
          context,
          question: message,
          history,
          language,
        }),
        schemaText: CHAT_SCHEMA_TEXT,
        validate: (text) => validateChatResponse(text, context),
        maxTokens: 1100,
        temperature: 0.3,
      });

      if (generation.ok) {
        content = generation.data;
        fallback = false;
        model = generation.response.model;
      } else {
        validationErrors = generation.errors;
        if (generation.lastResponse) model = generation.lastResponse.model;
        notice =
          "The AI response failed STRIDE validation, so a deterministic summary is shown instead.";
      }
    } catch (error) {
      const aiError = toAIError(error);
      validationErrors = [aiError.message];
      notice = `${aiError.message} Showing a deterministic summary instead.`;
    }

    if (!content) {
      content = buildDeterministicChatFallback(context, message, language);
      fallback = true;
    }
  }

  const citedEvidence = content.evidenceIds
    .map((id) => context.evidence.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => item != null)
    .map((item) => ({
      id: item.id,
      label: item.label,
      value: item.value,
      unit: item.unit,
      source: item.source,
      observedAt: item.observedAt,
      detail: item.detail,
    }));

  const assistantMessage = await AIMessage.create({
    conversationId: conversationObjectId,
    role: "assistant",
    content: content.answer,
    contextVersion: context.contextVersion,
    promptVersion: CHAT_PROMPT.promptVersion,
    model,
    evidenceIds: content.evidenceIds,
    evidence: citedEvidence,
    limitations: content.limitations,
    fallback,
  });

  const updatedConversation = await AIConversation.findByIdAndUpdate(
    conversationObjectId,
    {
      $set: { lastMessageAt: new Date() },
      $inc: { messageCount: 2 },
    },
    { new: true }
  ).lean();

  const coachRecommendation = buildCoachAuthority(context.data);
  const coachConflict = detectCoachConflict({
    coach: coachRecommendation,
    aiAnswer: content.answer,
    language,
  });

  return {
    conversation: serializeConversation(
      (updatedConversation ?? conversation) as ConversationLike
    ),
    userMessage: serializeMessage(userMessage.toObject() as MessageLike),
    message: serializeMessage(assistantMessage.toObject() as MessageLike),
    fallback,
    aiAvailable,
    notice,
    validationErrors,
    intent: classification.intent,
    intentConfidence: classification.confidence,
    context: contextSummary(context),
    contextEvidence: context.evidence,
    uncertainty: content.uncertainty ?? null,
    coachRecommendation,
    coachConflict,
  };
}

export async function listConversations(): Promise<SerializedConversation[]> {
  await connectMongo();
  const conversations = await AIConversation.find({ status: "active" })
    .sort({ lastMessageAt: -1, createdAt: -1 })
    .lean();
  return conversations.map((conversation) =>
    serializeConversation(conversation as ConversationLike)
  );
}

export async function getConversation(id: string) {
  await connectMongo();
  const conversation = await AIConversation.findById(id).lean();
  if (!conversation) return null;
  const messages = await AIMessage.find({ conversationId: id })
    .sort({ createdAt: 1 })
    .lean();
  return {
    conversation: serializeConversation(conversation as ConversationLike),
    messages: messages.map((message) => serializeMessage(message as MessageLike)),
  };
}

export async function deleteConversation(id: string) {
  await connectMongo();
  await AIMessage.deleteMany({ conversationId: id });
  return AIConversation.findByIdAndDelete(id).lean();
}
