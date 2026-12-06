import { requireApiSession } from "@/lib/auth/guard";
import { fail, ok } from "@/lib/utils/api-response";
import { rejectReconciliation } from "@/modules/workout-reconciliation";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { error } = await requireApiSession();
  if (error) return error;
  const { id } = await params;
  const doc = await rejectReconciliation(id);
  if (!doc) return fail("NOT_FOUND", "Reconciliation not found.", 404);
  return ok(doc);
}
