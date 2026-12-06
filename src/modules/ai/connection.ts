import { createProvider } from "@/modules/ai/provider";
import {
  getProviderConfigForTest,
  recordConnectionTest,
} from "@/modules/ai/settings";
import { toAIError } from "@/modules/ai/types";
import { recordUsage } from "@/modules/ai/usage";

export async function testAIConnection() {
  const started = Date.now();
  let model = "deepseek-chat";
  try {
    const config = await getProviderConfigForTest();
    model = config.model;
    const provider = createProvider(config);
    const response = await provider.generateResponse({
      model: config.model,
      messages: [
        {
          role: "system",
          content: "You are a connectivity probe. Reply with the single word OK.",
        },
        { role: "user", content: "ping" },
      ],
      // Reasoning models need headroom beyond the final short answer.
      maxTokens: 64,
      temperature: 0,
    });

    await recordUsage({
      provider: response.provider,
      model: response.model,
      requestType: "connection_test",
      usage: response.usage,
      latencyMs: response.latencyMs,
      status: "success",
    });
    await recordConnectionTest({ ok: true });

    return {
      ok: true,
      provider: response.provider,
      model: response.model,
      latencyMs: response.latencyMs,
      usage: response.usage,
      message: "DeepSeek connection looks good.",
    };
  } catch (error) {
    const aiError = toAIError(error);
    await recordUsage({
      provider: "deepseek",
      model,
      requestType: "connection_test",
      latencyMs: Date.now() - started,
      status: "failed",
      errorCode: aiError.code,
    }).catch(() => undefined);
    await recordConnectionTest({
      ok: false,
      error: aiError.message,
    }).catch(() => undefined);
    throw aiError;
  }
}
