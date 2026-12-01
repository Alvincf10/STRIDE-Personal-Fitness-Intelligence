import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { getTrainingDecision } from "@/modules/training-decision";

export async function GET(
  request: Request,
  context: { params: Promise<{ date: string }> }
) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { date } = await context.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return fail("VALIDATION_ERROR", "date must be YYYY-MM-DD", 400);
  }
  try {
    const force =
      new URL(request.url).searchParams.get("refresh") === "1";
    return ok(await getTrainingDecision({ date, forceRefresh: force }));
  } catch (err) {
    return fail(
      "DECISION_FAILED",
      err instanceof Error ? err.message : "Training decision failed.",
      500
    );
  }
}
