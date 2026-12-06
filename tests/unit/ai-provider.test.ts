import { describe, expect, it, vi } from "vitest";
import { DeepSeekProvider } from "@/modules/ai/deepseek-provider";
import { AIError } from "@/modules/ai/types";

function successBody(content = '{"ok":true}') {
  return {
    model: "deepseek-chat",
    choices: [
      {
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  };
}

function provider(fetchImpl: typeof fetch) {
  return new DeepSeekProvider({
    apiKey: "test-key",
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
    timeoutMs: 1000,
    maxRetries: 1,
    fetchImpl,
    sleep: async () => undefined,
  });
}

function requestBody(mockFetch: ReturnType<typeof vi.fn>, index: number) {
  const init = mockFetch.mock.calls[index][1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

describe("DeepSeekProvider", () => {
  it("returns text, usage, and model on success", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify(successBody()), { status: 200 })
    );

    const response = await provider(
      mockFetch as unknown as typeof fetch
    ).generateResponse({
      model: "deepseek-chat",
      messages: [{ role: "user", content: "hi" }],
    });

    expect(response.text).toBe('{"ok":true}');
    expect(response.model).toBe("deepseek-chat");
    expect(response.usage.totalTokens).toBe(15);
    expect(response.latencyMs).toBeGreaterThanOrEqual(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("retries transient provider errors once", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(successBody("recovered")), { status: 200 })
      );

    const response = await provider(
      mockFetch as unknown as typeof fetch
    ).generateResponse({
      model: "deepseek-chat",
      messages: [{ role: "user", content: "hi" }],
    });

    expect(response.text).toBe("recovered");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("does not retry an invalid API key", async () => {
    const mockFetch = vi.fn(async () => new Response("{}", { status: 401 }));

    await expect(
      provider(mockFetch as unknown as typeof fetch).generateResponse({
        model: "deepseek-chat",
        messages: [{ role: "user", content: "hi" }],
      })
    ).rejects.toMatchObject({ code: "AI_NOT_CONFIGURED" });

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("retries without json mode when the provider rejects response_format", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 400 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(successBody()), { status: 200 })
      );

    await provider(mockFetch as unknown as typeof fetch).generateResponse({
      model: "deepseek-chat",
      messages: [{ role: "user", content: "hi" }],
      jsonMode: true,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(requestBody(mockFetch, 0).response_format).toEqual({
      type: "json_object",
    });
    expect(requestBody(mockFetch, 1).response_format).toBeUndefined();
  });

  it("throws AIError when the completion is empty", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          model: "deepseek-chat",
          choices: [{ message: { content: "" }, finish_reason: "stop" }],
        }),
        { status: 200 }
      )
    );

    await expect(
      provider(mockFetch as unknown as typeof fetch).generateResponse({
        model: "deepseek-chat",
        messages: [{ role: "user", content: "hi" }],
      })
    ).rejects.toBeInstanceOf(AIError);
  });

  it("falls back to reasoning_content when content is empty", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          model: "deepseek/deepseek-v4-flash",
          choices: [
            {
              message: {
                role: "assistant",
                content: "",
                reasoning_content: "The user asked for OK.",
              },
              finish_reason: "length",
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
        }),
        { status: 200 }
      )
    );

    const response = await provider(
      mockFetch as unknown as typeof fetch
    ).generateResponse({
      model: "deepseek/deepseek-v4-flash",
      messages: [{ role: "user", content: "ping" }],
    });

    expect(response.text).toBe("The user asked for OK.");
  });
});

