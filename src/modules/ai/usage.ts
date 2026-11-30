import { connectMongo } from "@/lib/database/mongoose";
import { AIUsageLog } from "@/models";
import { AIError, type AIRequestType, type AIUsage } from "@/modules/ai/types";

export type UsageSummary = {
  date: string;
  requestCount: number;
  failedCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  dailyTokenLimit: number | null;
  remainingTokens: number | null;
  limitReached: boolean;
};

function utcDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export async function recordUsage(input: {
  provider: string;
  model: string;
  requestType: AIRequestType;
  usage?: AIUsage;
  latencyMs: number;
  status: "success" | "failed";
  errorCode?: string;
}) {
  await connectMongo();
  return AIUsageLog.create({
    provider: input.provider,
    model: input.model,
    requestType: input.requestType,
    promptTokens: input.usage?.promptTokens,
    completionTokens: input.usage?.completionTokens,
    totalTokens: input.usage?.totalTokens,
    latencyMs: input.latencyMs,
    status: input.status,
    errorCode: input.errorCode,
  });
}

export async function getUsageSummary(
  dailyTokenLimit: number | null,
  now: Date = new Date()
): Promise<UsageSummary> {
  await connectMongo();
  const start = startOfUtcDay(now);
  const logs = await AIUsageLog.find({ createdAt: { $gte: start } }).lean();

  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  let failedCount = 0;
  for (const log of logs) {
    promptTokens += log.promptTokens ?? 0;
    completionTokens += log.completionTokens ?? 0;
    totalTokens += log.totalTokens ?? 0;
    if (log.status === "failed") failedCount += 1;
  }

  const remaining =
    dailyTokenLimit == null ? null : Math.max(0, dailyTokenLimit - totalTokens);

  return {
    date: utcDateKey(now),
    requestCount: logs.length,
    failedCount,
    promptTokens,
    completionTokens,
    totalTokens,
    dailyTokenLimit,
    remainingTokens: remaining,
    limitReached: dailyTokenLimit != null && totalTokens >= dailyTokenLimit,
  };
}

export async function assertWithinDailyLimit(
  dailyTokenLimit: number | null,
  now: Date = new Date()
) {
  if (dailyTokenLimit == null) return;
  const summary = await getUsageSummary(dailyTokenLimit, now);
  if (summary.limitReached) {
    throw new AIError(
      "AI_DAILY_LIMIT_REACHED",
      `Daily AI token limit reached (${summary.totalTokens}/${dailyTokenLimit}). Try again tomorrow or raise the limit in Settings.`
    );
  }
}
