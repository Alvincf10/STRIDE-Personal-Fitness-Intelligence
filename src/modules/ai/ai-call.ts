import { buildCorrectionMessages } from "@/modules/ai/prompts";
import { createProvider } from "@/modules/ai/provider";
import {
  toAIError,
  type AIChatMessage,
  type AIProviderConfig,
  type AIRequestType,
  type AIResponse,
  type AILanguage,
} from "@/modules/ai/types";
import { recordUsage } from "@/modules/ai/usage";
import type { ValidationResult } from "@/modules/ai/validation";

export type ValidatedGeneration<T> =
  | { ok: true; data: T; response: AIResponse; errors: [] }
  | { ok: false; errors: string[]; lastResponse: AIResponse | null };

/**
 * Calls the provider, records token usage, validates the structured response,
 * and performs at most one correction retry (PRD §11.2).
 */
export async function generateValidated<T>(params: {
  config: AIProviderConfig;
  requestType: AIRequestType;
  language: AILanguage;
  messages: AIChatMessage[];
  schemaText: string;
  validate: (text: string) => ValidationResult<T>;
  maxTokens?: number;
  temperature?: number;
}): Promise<ValidatedGeneration<T>> {
  const provider = createProvider(params.config);
  let messages = params.messages;
  let lastResponse: AIResponse | null = null;
  let errors: string[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const started = Date.now();
    let response: AIResponse;
    try {
      response = await provider.generateResponse({
        model: params.config.model,
        messages,
        temperature: params.temperature ?? 0.2,
        maxTokens: params.maxTokens ?? 1200,
        jsonMode: true,
      });
    } catch (error) {
      const aiError = toAIError(error);
      await recordUsage({
        provider: params.config.provider,
        model: params.config.model,
        requestType: params.requestType,
        latencyMs: Date.now() - started,
        status: "failed",
        errorCode: aiError.code,
      }).catch(() => undefined);
      throw aiError;
    }

    lastResponse = response;
    await recordUsage({
      provider: response.provider,
      model: response.model,
      requestType: params.requestType,
      usage: response.usage,
      latencyMs: response.latencyMs,
      status: "success",
    }).catch(() => undefined);

    const validation = params.validate(response.text);
    if (validation.ok && validation.data != null) {
      return { ok: true, data: validation.data, response, errors: [] };
    }

    errors = validation.errors.length
      ? validation.errors
      : ["Response did not match the required schema."];

    if (attempt === 0) {
      messages = buildCorrectionMessages({
        originalMessages: params.messages,
        previousResponse: response.text,
        errors,
        language: params.language,
        schema: params.schemaText,
      });
    }
  }

  return { ok: false, errors, lastResponse };
}
