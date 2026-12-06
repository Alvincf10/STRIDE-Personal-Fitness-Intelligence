import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { confirmReconciliation } from "@/modules/workout-reconciliation";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;

  let activityId: string | undefined;
  try {
    const body = (await request.json()) as { activityId?: string };
    activityId = body.activityId;
  } catch {
    // body optional when record already has activityId
  }

  try {
    const doc = await confirmReconciliation(id, activityId);
    if (!doc) return fail("NOT_FOUND", "Reconciliation not found.", 404);
    return ok(doc);
  } catch (e) {
    return fail(
      "CONFIRM_FAILED",
      e instanceof Error ? e.message : "Confirm failed.",
      400
    );
  }
}
