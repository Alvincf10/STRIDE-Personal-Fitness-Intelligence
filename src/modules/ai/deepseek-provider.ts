import {
  AIError,
  type AIProvider,
  type AIProviderConfig,
  type AIRequest,
  type AIResponse,
  type AIUsage,
} from "@/modules/ai/types";

type FetchLike = typeof fetch;

type DeepSeekProviderOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
};

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function defaultSleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * DeepSeek provider (OpenAI-compatible chat completions).
 * Domain services only see the AIProvider interface — never this endpoint.
 */
export class DeepSeekProvider implements AIProvider {
  readonly name = "deepseek";

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: DeepSeekProviderOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.model = options.model;
    this.timeoutMs = options.timeoutMs ?? 45_000;
    this.maxRetries = options.maxRetries ?? 1;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? defaultSleep;
  }

  static fromConfig(config: AIProviderConfig, overrides?: Partial<DeepSeekProviderOptions>) {
    return new DeepSeekProvider({
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      timeoutMs: config.timeoutMs,
      ...overrides,
    });
  }

  async generateResponse(request: AIRequest): Promise<AIResponse> {
    const started = Date.now();
    let lastError: AIError | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.performRequest(request, false);
        return {
          ...response,
          latencyMs: Date.now() - started,
        };
      } catch (error) {
        const aiError =
          error instanceof AIError
            ? error
            : new AIError("AI_PROVIDER_ERROR", "DeepSeek request failed.");

        // A provider may reject json_object mode; retry once without it.
        if (
          aiError.code === "AI_PROVIDER_ERROR" &&
          aiError.status === 400 &&
          request.jsonMode &&
          !aiError.providerCode?.includes("json_mode_retry")
        ) {
          try {
            const response = await this.performRequest(request, true);
            return { ...response, latencyMs: Date.now() - started };
          } catch (retryError) {
            lastError =
              retryError instanceof AIError
                ? retryError
                : new AIError("AI_PROVIDER_ERROR", "DeepSeek request failed.");
            continue;
          }
        }

        lastError = aiError;
        if (!aiError.retryable || attempt >= this.maxRetries) {
          throw aiError;
        }
        await this.sleep(400 * (attempt + 1));
      }
    }

    throw lastError ?? new AIError("AI_PROVIDER_ERROR", "DeepSeek request failed.");
  }

  private async performRequest(
    request: AIRequest,
    dropJsonMode: boolean
  ): Promise<Omit<AIResponse, "latencyMs">> {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      request.timeoutMs ?? this.timeoutMs
    );

    const body: Record<string, unknown> = {
      model: request.model || this.model,
      messages: request.messages,
      temperature: request.temperature ?? 0.2,
      max_tokens: request.maxTokens ?? 1200,
      stream: false,
    };
    if (request.jsonMode && !dropJsonMode) {
      body.response_format = { type: "json_object" };
    }

    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) {
        throw new AIError(
          "AI_TIMEOUT",
          `DeepSeek request exceeded ${request.timeoutMs ?? this.timeoutMs} ms.`,
          { retryable: true }
        );
      }
      throw new AIError("AI_PROVIDER_ERROR", "Could not reach DeepSeek.", {
        retryable: true,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      const providerCode = extractProviderCode(detail);
      if (res.status === 401 || res.status === 403) {
        throw new AIError(
          "AI_NOT_CONFIGURED",
          "DeepSeek rejected the API key. Check the stored key.",
          { providerCode }
        );
      }
      if (res.status === 429) {
        throw new AIError(
          "AI_RATE_LIMITED",
          "DeepSeek rate limit reached. Try again shortly.",
          { retryable: true, providerCode }
        );
      }
      throw new AIError(
        "AI_PROVIDER_ERROR",
        `DeepSeek responded with HTTP ${res.status}.`,
        {
          retryable: RETRYABLE_STATUS.has(res.status),
          providerCode: dropJsonMode
            ? `${providerCode ?? "http"}json_mode_retry`
            : providerCode,
          status: res.status,
        }
      );
    }

    const json = (await res.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!json) {
      throw new AIError("AI_INVALID_RESPONSE", "DeepSeek returned invalid JSON.");
    }

    const choices = Array.isArray(json.choices) ? json.choices : [];
    const first = asRecord(choices[0]);
    const message = asRecord(first?.message);
    const content =
      typeof message?.content === "string" ? message.content.trim() : "";
    // Reasoning models (e.g. deepseek-v4-flash via Command Code) may spend the
    // token budget on reasoning_content and leave content empty.
    const reasoning =
      typeof message?.reasoning_content === "string"
        ? message.reasoning_content.trim()
        : "";
    const text = content || reasoning;
    if (!text) {
      throw new AIError(
        "AI_INVALID_RESPONSE",
        "DeepSeek returned an empty completion."
      );
    }

    const usageRecord = asRecord(json.usage);
    const usage: AIUsage = {
      promptTokens: asNumber(usageRecord?.prompt_tokens),
      completionTokens: asNumber(usageRecord?.completion_tokens),
      totalTokens: asNumber(usageRecord?.total_tokens),
    };

    return {
      text,
      model: typeof json.model === "string" ? json.model : request.model,
      provider: this.name,
      usage,
      finishReason:
        typeof first?.finish_reason === "string" ? first.finish_reason : null,
    };
  }
}

function extractProviderCode(detail: string): string | undefined {
  if (!detail) return undefined;
  try {
    const parsed = JSON.parse(detail) as Record<string, unknown>;
    const error = asRecord(parsed.error);
    if (typeof error?.code === "string") return error.code;
    if (typeof error?.type === "string") return error.type;
  } catch {
    // Non-JSON error body.
  }
  return undefined;
}
