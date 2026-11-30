import { requireApiSession } from "@/lib/auth/guard";
import { ok } from "@/lib/utils/api-response";
import { listConversations } from "@/modules/ai/chat";
import { aiFail } from "@/modules/ai/http";

export async function GET() {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    return ok(await listConversations());
  } catch (err) {
    return aiFail(err);
  }
}
