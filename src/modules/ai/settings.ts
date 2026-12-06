import { getEnv } from "@/config/env";
import { connectMongo } from "@/lib/database/mongoose";
import { decryptSecret, encryptSecret, hasEncryptionKey } from "@/lib/encryption/aes";
import { AISettings } from "@/models";
import {
  AIError,
  type AIProviderConfig,
  type AILanguage,
} from "@/modules/ai/types";
import {
  assertWithinDailyLimit,
  getUsageSummary,
} from "@/modules/ai/usage";

export const AI_PROVIDER = "deepseek";
export const DEFAULT_MODEL = "deepseek/deepseek-v4-flash";
export const DEFAULT_BASE_URL = "https://api.commandcode.ai/provider/v1";

export type AISettingsView = {
  provider: "deepseek";
  enabled: boolean;
  model: string;
  baseUrl: string | null;
  language: AILanguage;
  dailyTokenLimit: number | null;
  hasApiKey: boolean;
  apiKeySource: "stored" | "env" | "none";
  maskedApiKey: string | null;
  lastTestedAt: string | null;
  lastTestStatus: "success" | "failed" | null;
  lastTestError: string | null;
  updatedAt: string;
  usage: Awaited<ReturnType<typeof getUsageSummary>>;
};

async function getOrCreateSettingsDocument() {
  await connectMongo();
  const existing = await AISettings.findOne();
  if (existing) return existing;
  const env = getEnv();
  return AISettings.create({
    provider: AI_PROVIDER,
    enabled: Boolean(env.DEEPSEEK_API_KEY),
    model: env.DEEPSEEK_MODEL || DEFAULT_MODEL,
    baseUrl: env.DEEPSEEK_BASE_URL || DEFAULT_BASE_URL,
    language: "id",
  });
}

function apiKeyFrom(settings: {
  encryptedApiKey?: string | null;
}): { key: string; source: "stored" | "env" | "none"; storedCorrupt?: boolean } {
  if (settings.encryptedApiKey) {
    try {
      const key = decryptSecret(settings.encryptedApiKey);
      if (key) return { key, source: "stored" };
    } catch {
      // Stored ciphertext cannot be decrypted (e.g. ENCRYPTION_KEY rotated).
      const envKey = getEnv().DEEPSEEK_API_KEY;
      if (envKey) return { key: envKey, source: "env", storedCorrupt: true };
      return { key: "", source: "none", storedCorrupt: true };
    }
  }
  const envKey = getEnv().DEEPSEEK_API_KEY;
  if (envKey) return { key: envKey, source: "env" };
  return { key: "", source: "none" };
}

export function resolveProviderConfig(settings: {
  provider: "deepseek";
  model?: string | null;
  baseUrl?: string | null;
  encryptedApiKey?: string | null;
}): AIProviderConfig {
  const env = getEnv();
  const { key, storedCorrupt } = apiKeyFrom(settings);
  if (!key) {
    throw new AIError(
      "AI_NOT_CONFIGURED",
      storedCorrupt
        ? "Stored DeepSeek API key cannot be decrypted. Paste the key again in Settings > AI."
        : "DeepSeek API key is not configured. Add it in Settings > AI."
    );
  }
  return {
    provider: settings.provider ?? AI_PROVIDER,
    apiKey: key,
    baseUrl: settings.baseUrl || env.DEEPSEEK_BASE_URL || DEFAULT_BASE_URL,
    model: settings.model || env.DEEPSEEK_MODEL || DEFAULT_MODEL,
    timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
  };
}

export function resolveProviderConfigFromEnv(): AIProviderConfig {
  const env = getEnv();
  return {
    provider: AI_PROVIDER,
    apiKey: env.DEEPSEEK_API_KEY,
    baseUrl: env.DEEPSEEK_BASE_URL || DEFAULT_BASE_URL,
    model: env.DEEPSEEK_MODEL || DEFAULT_MODEL,
    timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
  };
}

export async function getResolvedProviderConfig(): Promise<AIProviderConfig> {
  const settings = await getOrCreateSettingsDocument();
  if (!isAIEnabled(settings)) {
    throw new AIError(
      "AI_DISABLED",
      "AI features are turned off. Enable them in Settings > AI."
    );
  }
  const config = resolveProviderConfig(settings);
  await assertWithinDailyLimit(settings.dailyTokenLimit ?? null);
  return config;
}

/** Resolve credentials for a connection test even when AI is disabled. */
export async function getProviderConfigForTest(): Promise<AIProviderConfig> {
  const settings = await getOrCreateSettingsDocument();
  return resolveProviderConfig(settings);
}

function isAIEnabled(settings: {
  enabled?: boolean | null;
  encryptedApiKey?: string | null;
}) {
  if (settings.enabled) return true;
  // An env-provided key still requires the explicit enable flag.
  return false;
}

export async function getAISettingsView(): Promise<AISettingsView> {
  const settings = await getOrCreateSettingsDocument();
  const { source } = apiKeyFrom(settings);
  const usage = await getUsageSummary(settings.dailyTokenLimit ?? null);
  return {
    provider: settings.provider ?? AI_PROVIDER,
    enabled: Boolean(settings.enabled),
    model: settings.model || DEFAULT_MODEL,
    baseUrl: settings.baseUrl ?? null,
    language: (settings.language as AILanguage) ?? "id",
    dailyTokenLimit: settings.dailyTokenLimit ?? null,
    hasApiKey: source !== "none",
    apiKeySource: source,
    maskedApiKey: source === "none" ? null : "••••••••••••••••",
    lastTestedAt: settings.lastTestedAt
      ? new Date(settings.lastTestedAt).toISOString()
      : null,
    lastTestStatus: settings.lastTestStatus ?? null,
    lastTestError: settings.lastTestError ?? null,
    updatedAt: new Date(
      (settings as { updatedAt?: Date }).updatedAt ?? Date.now()
    ).toISOString(),
    usage,
  };
}

export async function updateAISettings(input: {
  enabled?: boolean;
  model?: string;
  baseUrl?: string | null;
  language?: AILanguage;
  dailyTokenLimit?: number | null;
  apiKey?: string;
  clearApiKey?: boolean;
}) {
  const settings = await getOrCreateSettingsDocument();
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};

  if (input.enabled != null) $set.enabled = input.enabled;
  if (input.model != null) {
    if (!input.model.trim()) {
      throw new AIError("AI_NOT_CONFIGURED", "Model name cannot be empty.", {
        status: 400,
      });
    }
    $set.model = input.model.trim();
  }
  if (input.language != null) $set.language = input.language;
  if (input.baseUrl === null) {
    $unset.baseUrl = 1;
  } else if (input.baseUrl != null) {
    $set.baseUrl = input.baseUrl.trim() || null;
    if (!$set.baseUrl) {
      delete $set.baseUrl;
      $unset.baseUrl = 1;
    }
  }
  if (input.dailyTokenLimit === null) {
    $unset.dailyTokenLimit = 1;
  } else if (input.dailyTokenLimit != null) {
    $set.dailyTokenLimit = input.dailyTokenLimit;
  }
  if (input.clearApiKey) {
    $unset.encryptedApiKey = 1;
    $unset.lastTestStatus = 1;
    $unset.lastTestError = 1;
    $unset.lastTestedAt = 1;
  } else if (input.apiKey != null && input.apiKey.trim()) {
    if (!hasEncryptionKey()) {
      throw new AIError(
        "AI_NOT_CONFIGURED",
        "ENCRYPTION_KEY is not configured, so the API key cannot be stored securely.",
        { status: 400 }
      );
    }
    $set.encryptedApiKey = encryptSecret(input.apiKey.trim());
    // A new key invalidates any previous connection-test result.
    $unset.lastTestStatus = 1;
    $unset.lastTestError = 1;
    $unset.lastTestedAt = 1;
    // Saving a key implies the user wants AI available.
    if (input.enabled == null) $set.enabled = true;
  }

  const update: Record<string, unknown> = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;

  if (Object.keys(update).length) {
    await AISettings.findByIdAndUpdate(settings._id, update).lean();
  }
  return getAISettingsView();
}

export async function recordConnectionTest(result: {
  ok: boolean;
  error?: string;
}) {
  await connectMongo();
  await AISettings.findOneAndUpdate(
    {},
    {
      $set: {
        lastTestedAt: new Date(),
        lastTestStatus: result.ok ? "success" : "failed",
        ...(result.ok
          ? { lastTestError: null }
          : { lastTestError: result.error ?? "Connection test failed." }),
      },
    },
    { upsert: true, setDefaultsOnInsert: true }
  );
}

export async function disconnectAI() {
  await connectMongo();
  await AISettings.findOneAndUpdate(
    {},
    {
      $set: { enabled: false, lastTestStatus: null, lastTestError: null },
      $unset: { encryptedApiKey: 1, lastTestedAt: 1 },
    },
    { upsert: true, setDefaultsOnInsert: true }
  );
  return getAISettingsView();
}

export { assertWithinDailyLimit };
