import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { recalculateTrainingDecision } from "@/modules/training-decision";

export async function POST(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    const body = (await request.json().catch(() => null)) as {
      date?: string;
    } | null;
    const decision = await recalculateTrainingDecision(body?.date);
    return ok(decision, { status: 202 });
  } catch (err) {
    return fail(
      "DECISION_RECALC_FAILED",
      err instanceof Error ? err.message : "Recalculation failed.",
      500
    );
  }
}
