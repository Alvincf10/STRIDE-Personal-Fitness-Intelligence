import { requireApiSession } from "@/lib/auth/guard";
import { ok } from "@/lib/utils/api-response";
import { aiFail } from "@/modules/ai/http";
import { disconnectAI } from "@/modules/ai/settings";

export async function POST() {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    return ok(await disconnectAI());
  } catch (err) {
    return aiFail(err);
  }
}
