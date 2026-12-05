import { z } from "zod";
import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { recordDecisionOutcome } from "@/modules/training-decision";

const schema = z.object({
  decisionId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(["followed", "modified", "skipped", "not_applicable"]),
  note: z.string().max(280).optional(),
});

export async function POST(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;
  const json = await request.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid outcome payload.", 400);
  }
  try {
    return ok(await recordDecisionOutcome(parsed.data));
  } catch (err) {
    return fail(
      "OUTCOME_FAILED",
      err instanceof Error ? err.message : "Failed to record outcome.",
      400
    );
  }
}
