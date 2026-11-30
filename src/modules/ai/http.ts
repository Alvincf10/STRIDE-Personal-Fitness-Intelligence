import { fail } from "@/lib/utils/api-response";
import { resetRateLimits, checkRateLimit } from "@/lib/utils/rate-limit";
import { toAIError } from "@/modules/ai/types";

export function aiFail(error: unknown) {
  const aiError = toAIError(error);
  return fail(aiError.code, aiError.message, aiError.status);
}

export function enforceRateLimit(key: string, limit: number, windowMs: number) {
  const result = checkRateLimit(key, limit, windowMs);
  if (result.allowed) return null;
  return fail(
    "AI_RATE_LIMITED",
    `Too many AI requests. Try again in ${result.retryAfterSeconds}s.`,
    429,
    { headers: { "Retry-After": String(result.retryAfterSeconds) } }
  );
}

export { resetRateLimits };
