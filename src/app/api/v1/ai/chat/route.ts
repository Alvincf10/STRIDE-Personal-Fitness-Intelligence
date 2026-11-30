import { z } from "zod";
import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { sendChatMessage } from "@/modules/ai/chat";
import { aiFail, enforceRateLimit } from "@/modules/ai/http";

const chatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  conversationId: z.string().min(1).optional(),
  language: z.enum(["id", "en"]).optional(),
});

export async function POST(request: Request) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const limited = enforceRateLimit(`ai:chat:${session!.username}`, 20, 60_000);
  if (limited) return limited;

  const json = await request.json().catch(() => null);
  const parsed = chatSchema.safeParse(json);
  if (!parsed.success) {
    return fail(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid chat payload."
    );
  }

  try {
    return ok(await sendChatMessage(parsed.data));
  } catch (err) {
    return aiFail(err);
  }
}
