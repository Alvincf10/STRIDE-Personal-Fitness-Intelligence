export type AILanguage = "id" | "en";

export type AIRequestType =
  | "chat"
  | "weekly_review"
  | "connection_test"
  | "plan_proposal";

export type AIErrorCode =
  | "AI_DISABLED"
  | "AI_NOT_CONFIGURED"
  | "AI_TIMEOUT"
  | "AI_RATE_LIMITED"
  | "AI_PROVIDER_ERROR"
  | "AI_INVALID_RESPONSE"
  | "AI_DAILY_LIMIT_REACHED"
  | "AI_UNAVAILABLE";

export class AIError extends Error {
  readonly code: AIErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly providerCode?: string;

  constructor(
    code: AIErrorCode,
    message: string,
    options?: { retryable?: boolean; providerCode?: string; status?: number }
  ) {
    super(message);
    this.name = "AIError";
    this.code = code;
    this.retryable = options?.retryable ?? false;
    this.providerCode = options?.providerCode;
    this.status = options?.status ?? aiErrorStatus(code);
  }
}

export function aiErrorStatus(code: AIErrorCode): number {
  switch (code) {
    case "AI_DISABLED":
      return 409;
    case "AI_NOT_CONFIGURED":
      return 409;
    case "AI_DAILY_LIMIT_REACHED":
      return 429;
    case "AI_RATE_LIMITED":
      return 429;
    case "AI_TIMEOUT":
      return 504;
    case "AI_UNAVAILABLE":
      return 503;
    case "AI_INVALID_RESPONSE":
      return 502;
    default:
      return 502;
  }
}

export function isAIError(error: unknown): error is AIError {
  return error instanceof AIError;
}

export function toAIError(error: unknown): AIError {
  if (isAIError(error)) return error;
  const message =
    error instanceof Error ? error.message : "AI request failed unexpectedly.";
  return new AIError("AI_PROVIDER_ERROR", message);
}

export type AIChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type AIProviderConfig = {
  provider: "deepseek";
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
};

export type AIRequest = {
  model: string;
  messages: AIChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
};

export type AIUsage = {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
};

export type AIResponse = {
  text: string;
  model: string;
  provider: string;
  usage: AIUsage;
  finishReason: string | null;
  latencyMs: number;
};

export interface AIProvider {
  readonly name: string;
  generateResponse(request: AIRequest): Promise<AIResponse>;
}
