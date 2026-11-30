import { requireApiSession } from "@/lib/auth/guard";
import { ok } from "@/lib/utils/api-response";
import { testAIConnection } from "@/modules/ai/connection";
import { aiFail, enforceRateLimit } from "@/modules/ai/http";

export async function POST() {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const limited = enforceRateLimit(
    `ai:test:${session!.username}`,
    5,
    60_000
  );
  if (limited) return limited;
  try {
    return ok(await testAIConnection());
  } catch (err) {
    return aiFail(err);
  }
}
