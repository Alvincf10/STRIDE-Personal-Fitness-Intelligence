import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { runHistoricalReconciliation } from "@/modules/workout-reconciliation";

export async function POST() {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    const result = await runHistoricalReconciliation();
    return ok({
      scannedSessions: result.scannedSessions,
      records: result.records,
      completed: result.completed,
      partial: result.partial,
      needsReview: result.needsReview,
      missed: result.missed,
    });
  } catch (e) {
    return fail(
      "HISTORICAL_RECONCILE_FAILED",
      e instanceof Error ? e.message : "Historical reconciliation failed.",
      500
    );
  }
}
