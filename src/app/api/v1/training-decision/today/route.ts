import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { getTrainingDecision } from "@/modules/training-decision";

export async function GET(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    const force =
      new URL(request.url).searchParams.get("refresh") === "1";
    return ok(await getTrainingDecision({ forceRefresh: force }));
  } catch (err) {
    return fail(
      "DECISION_FAILED",
      err instanceof Error ? err.message : "Training decision failed.",
      500
    );
  }
}
