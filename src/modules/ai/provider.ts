import { getEnv } from "@/config/env";
import { DeepSeekProvider } from "@/modules/ai/deepseek-provider";
import type { AIProvider, AIProviderConfig } from "@/modules/ai/types";

export function createProvider(config: AIProviderConfig): AIProvider {
  switch (config.provider) {
    case "deepseek":
      return DeepSeekProvider.fromConfig(config);
    default:
      throw new Error(`Unsupported AI provider: ${config.provider}`);
  }
}

export function envProviderDefaults(): Omit<AIProviderConfig, "apiKey"> & {
  apiKey: string;
} {
  const env = getEnv();
  return {
    provider: "deepseek",
    apiKey: env.DEEPSEEK_API_KEY,
    baseUrl: env.DEEPSEEK_BASE_URL,
    model: env.DEEPSEEK_MODEL,
    timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
  };
}
