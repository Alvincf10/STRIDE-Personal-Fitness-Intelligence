import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { listTrainingDecisionHistory } from "@/modules/training-decision";

export async function GET(request: Request) {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    const url = new URL(request.url);
    const date = url.searchParams.get("date") ?? undefined;
    const limit = Number(url.searchParams.get("limit") ?? "30");
    return ok(await listTrainingDecisionHistory({ date, limit }));
  } catch (err) {
    return fail(
      "DECISION_HISTORY_FAILED",
      err instanceof Error ? err.message : "Failed to load decision history.",
      500
    );
  }
}
