import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { recalculateDerivedMetrics } from "@/modules/calculation-engine";

export async function POST() {
  const { error } = await requireApiSession();
  if (error) return error;
  try {
    const result = await recalculateDerivedMetrics();
    return ok(result, { status: 202 });
  } catch (err) {
    return fail(
      "RECALC_FAILED",
      err instanceof Error ? err.message : "Derived metric recalculation failed.",
      500
    );
  }
}
