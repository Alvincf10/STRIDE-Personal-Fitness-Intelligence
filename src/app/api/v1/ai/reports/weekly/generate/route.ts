import { z } from "zod";
import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { aiFail, enforceRateLimit } from "@/modules/ai/http";
import { generateWeeklyReview } from "@/modules/ai/weekly-review";

const generateSchema = z.object({
  start: z.string().min(1).optional(),
  end: z.string().min(1).optional(),
  force: z.boolean().optional(),
  language: z.enum(["id", "en"]).optional(),
});

export async function POST(request: Request) {
  const { session, error } = await requireApiSession();
  if (error) return error;
  const limited = enforceRateLimit(
    `ai:weekly:${session!.username}`,
    6,
    60_000
  );
  if (limited) return limited;

  const json = await request.json().catch(() => null);
  const parsed = generateSchema.safeParse(json ?? {});
  if (!parsed.success) {
    return fail(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid weekly review payload."
    );
  }

  try {
    return ok(await generateWeeklyReview(parsed.data));
  } catch (err) {
    return aiFail(err);
  }
}
